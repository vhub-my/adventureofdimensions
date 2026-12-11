<?php
// Adventure of Dimensions — shared server helpers for auth.php and api.php.
// This file is only ever include()d; server/.htaccess denies direct web access to it.

declare(strict_types=1);

const AOD_TOKEN_DAYS   = 30;        // session lifetime (sliding: renewed on use)
const AOD_SAVE_MAX     = 1048576;   // 1 MB save string cap
const AOD_FAIL_WINDOW  = 600;       // 10 minutes
const AOD_FAIL_USER    = 8;         // failed logins per username per window
const AOD_FAIL_IP      = 30;        // failed logins per IP per window (schools share one IP behind NAT)
const AOD_REG_IP       = 20;        // new accounts per IP per hour
const AOD_CHAT_MAX     = 160;
// The game master: only these accounts (lower case) get the Game Master tools, the "Skip training" button,
// hero switching and the registration approvals. New accounts wait for a game master to approve them.
const AOD_ADMINS       = ['gamemaster'];
const AOD_APPROVAL     = true;      // false: new accounts can play straight away
const AOD_PENDING_MAX  = 200;       // waiting registrations kept at most (oldest are dropped first)

function aod_is_admin(string $lname): bool { return in_array(strtolower($lname), AOD_ADMINS, true); }

function aod_out(array $a): void
{
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    $j = (string)json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    // gzip bigger replies (a crowded realm is ~12 KB of JSON -> ~2 KB)
    if (strlen($j) > 1400 && function_exists('gzencode') && str_contains((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip')) {
        header('Content-Encoding: gzip');
        header('Vary: Accept-Encoding');
        $j = gzencode($j, 3);
    }
    header('Content-Length: ' . strlen($j));
    echo $j;
    exit;
}

// Directory for every server-side file (SQLite DB, realm files, locks). It must not be web
// readable: we drop an .htaccess "Require all denied" (LiteSpeed/Apache honour it) and an empty
// index.html. Override with the AOD_DATA environment variable to place it outside public_html.
function aod_dir(): string
{
    static $dir = null;
    if ($dir !== null) return $dir;
    $dir = getenv('AOD_DATA') ?: dirname(__DIR__) . '/data';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    if (!file_exists($dir . '/.htaccess')) @file_put_contents($dir . '/.htaccess', "Require all denied\n");
    if (!file_exists($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');
    if (!is_dir($dir . '/realms')) @mkdir($dir . '/realms', 0750);
    return $dir;
}

function aod_db(): PDO
{
    static $db = null;
    if ($db) return $db;
    $path = aod_dir() . '/aod.sqlite';
    $fresh = !file_exists($path);
    $db = new PDO('sqlite:' . $path, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout = 4000');
    if ($fresh) {
        $db->exec('PRAGMA journal_mode = WAL');
        $db->exec('CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            lname TEXT NOT NULL UNIQUE,
            pass TEXT NOT NULL,
            created INTEGER NOT NULL,
            save TEXT, save_t INTEGER,
            save_prev TEXT, save_prev_t INTEGER,
            conn TEXT, realm INTEGER, realm_t INTEGER)');
        $db->exec('CREATE TABLE IF NOT EXISTS sessions (th TEXT PRIMARY KEY, uid INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS sessions_uid ON sessions(uid)');
        $db->exec('CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS hits_k ON hits(k, t)');
    }
    // accounts made before approvals existed stay approved ('ok'); new ones start 'pending'
    $cols = array_column($db->query('PRAGMA table_info(users)')->fetchAll(), 'name');
    if (!in_array('status', $cols, true)) $db->exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'ok'");
    return $db;
}

function aod_ip(): string
{
    // REMOTE_ADDR only: forwarded headers are client controlled and would let anyone dodge limits.
    return (string)($_SERVER['REMOTE_ADDR'] ?? '0');
}

function aod_th(string $token): string { return hash('sha256', $token); }

function aod_input(int $max): array
{
    $raw = file_get_contents('php://input', false, null, 0, $max + 1);
    if ($raw === false || strlen($raw) > $max) aod_out(['err' => 'big']);
    $in = json_decode($raw, true);
    return is_array($in) ? $in : [];
}

// ---- rate limiting (rows in `hits`: k = "lf:u:<name>", "lf:ip:<ip>", "reg:ip:<ip>") ----
function aod_hits(string $k, int $window): int
{
    $q = aod_db()->prepare('SELECT COUNT(*) FROM hits WHERE k = ? AND t > ?');
    $q->execute([$k, time() - $window]);
    return (int)$q->fetchColumn();
}
function aod_hit(string $k): void
{
    aod_db()->prepare('INSERT INTO hits (k, t) VALUES (?, ?)')->execute([$k, time()]);
}
function aod_gc(): void
{
    if (mt_rand(1, 50) !== 1) return;
    $db = aod_db();
    $db->prepare('DELETE FROM hits WHERE t < ?')->execute([time() - 7200]);
    $db->prepare('DELETE FROM sessions WHERE expires < ?')->execute([time()]);
}

// Looks up a session token. Returns the user row (without password/save) or null.
function aod_session(?string $token, bool $touch = true): ?array
{
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/', $token)) return null;
    $db = aod_db();
    $th = aod_th($token);
    $q = $db->prepare("SELECT s.expires, u.id, u.name, u.lname, u.conn, u.realm, u.realm_t FROM sessions s JOIN users u ON u.id = s.uid WHERE s.th = ? AND u.status = 'ok'");
    $q->execute([$th]);
    $r = $q->fetch();
    if (!$r || $r['expires'] < time()) return null;
    if ($touch && $r['expires'] < time() + AOD_TOKEN_DAYS * 86400 - 3600) {
        $db->prepare('UPDATE sessions SET expires = ? WHERE th = ?')->execute([time() + AOD_TOKEN_DAYS * 86400, $th]);
    }
    $r['th'] = $th;
    return $r;
}

function aod_new_session(int $uid): string
{
    $token = bin2hex(random_bytes(32));
    aod_db()->prepare('INSERT INTO sessions (th, uid, created, expires) VALUES (?, ?, ?, ?)')
        ->execute([aod_th($token), $uid, time(), time() + AOD_TOKEN_DAYS * 86400]);
    return $token;
}

// Public player id for an account (stable, so a reload keeps your party).
function aod_pid(int $uid): string { return 'p' . base_convert((string)$uid, 10, 36); }

// ---- chat safety ----
function aod_clean_text($m, int $max = AOD_CHAT_MAX): string
{
    if (!is_string($m)) return '';
    if (!mb_check_encoding($m, 'UTF-8')) $m = mb_convert_encoding($m, 'UTF-8', 'UTF-8');
    // control chars, format chars (zero-width, bidi overrides), private use, unassigned
    $m = preg_replace('/[\p{C}]+/u', ' ', $m) ?? '';
    $m = preg_replace('/\s+/u', ' ', $m) ?? '';
    $m = trim($m);
    if (mb_strlen($m) > $max) $m = mb_substr($m, 0, $max);
    return aod_filter($m);
}

function aod_filter(string $m): string
{
    static $rx = null;
    if ($rx === null) {
        $L = ['a' => '[a@4]', 'e' => '[e3]', 'i' => '[i1!l|]', 'o' => '[o0]', 's' => '[s5$z]', 't' => '[t7+]', 'g' => '[g9]', 'b' => '[b8]', 'l' => '[l1|i]'];
        $mk = function (string $w, bool $bound) use ($L): string {
            $p = [];
            foreach (str_split($w) as $c) $p[] = ($L[$c] ?? preg_quote($c, '/')) . '+';
            $core = implode('[\s._*\-]*', $p); // f.u.c.k, f u c k, fuuuck
            return $bound ? '(?<![a-z0-9])' . $core . '(?![a-z0-9])' : $core;
        };
        // matched anywhere inside a word
        $any = ['fuck', 'fuk', 'fck', 'shit', 'cunt', 'bitch', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'pussy', 'penis', 'vagina', 'dildo', 'porn', 'rape', 'retard', 'wank', 'twat', 'bastard', 'asshole', 'motherf'];
        // matched only as whole words (avoid "class", "cockroach", "Dickens"...)
        $whole = ['ass', 'arse', 'dick', 'cock', 'fag', 'sex', 'sexy', 'boob', 'boobs', 'tits', 'kys', 'nazi', 'hoe', 'cum', 'stfu', 'wtf', 'dumbass', 'jackass', 'kill yourself'];
        $parts = [];
        foreach ($any as $w) $parts[] = $mk($w, false);
        foreach ($whole as $w) $parts[] = $mk(str_replace(' ', '', $w), true);
        $rx = '/' . implode('|', $parts) . '/iu';
    }
    $m = preg_replace($rx, '***', $m) ?? '';
    // personal info guard for kids: links, e-mail addresses and phone-number-like digit runs
    $m = preg_replace('~\b(?:https?://|www\.)\S+|\b[\w.+-]+@[\w-]+\.[\w.]+|\b[\w-]+\.(?:com|net|org|gg|io|co|tv|me|ly|xyz)\b\S*~iu', '***', $m) ?? '';
    $m = preg_replace('/(?:\d[\s.\-()]*){7,}/', '*** ', $m) ?? '';
    return trim($m);
}
