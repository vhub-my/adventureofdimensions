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
    if ((int)$db->query('PRAGMA user_version')->fetchColumn() < AOD_SCHEMA) aod_migrate($db);
    return $db;
}

// Schema upgrades, run once per database (PRAGMA user_version). Safe to run twice: every step checks first.
//   1: users.status ('ok' | 'pending' | 'suspended'), users.seen (last activity, unix s), users.summ (small JSON
//      summary of the save for the game master's player list), activity (seconds played and sessions per user per
//      UTC day, kept 60 days) and gm_log (what the game master did).
//   2: users.save_rev (counts writes of the save) and users.save_own (which game window may write it: the one that
//      logged in or resumed last, so an older tab or phone can never overwrite newer progress), and save_bak (daily
//      copies of every hero, kept 14 days, plus a copy before "Start over" and before a game master restore).
//   3: chars: an account's other characters (one per hero). users.save stays the character being played; auth.php
//      'switch' parks it here and brings another back, so saving, backups and the game master tools are unchanged.
const AOD_SCHEMA = 3;
function aod_migrate(PDO $db): void
{
    $db->exec('BEGIN IMMEDIATE');
    try {
        $cols = array_column($db->query('PRAGMA table_info(users)')->fetchAll(), 'name');
        // accounts made before approvals existed stay approved ('ok'); new ones start 'pending'
        if (!in_array('status', $cols, true)) $db->exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'ok'");
        if (!in_array('seen', $cols, true)) $db->exec('ALTER TABLE users ADD COLUMN seen INTEGER');
        if (!in_array('summ', $cols, true)) $db->exec('ALTER TABLE users ADD COLUMN summ TEXT');
        $db->exec('CREATE TABLE IF NOT EXISTS activity (uid INTEGER NOT NULL, day INTEGER NOT NULL, secs INTEGER NOT NULL DEFAULT 0, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (uid, day))');
        $db->exec('CREATE INDEX IF NOT EXISTS activity_day ON activity(day)');
        $db->exec('CREATE TABLE IF NOT EXISTS gm_log (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, gm TEXT NOT NULL, act TEXT NOT NULL, target TEXT, info TEXT)');
        if (!in_array('save_rev', $cols, true)) $db->exec('ALTER TABLE users ADD COLUMN save_rev INTEGER NOT NULL DEFAULT 0');
        if (!in_array('save_own', $cols, true)) $db->exec('ALTER TABLE users ADD COLUMN save_own TEXT');
        $db->exec('CREATE TABLE IF NOT EXISTS save_bak (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL, t INTEGER NOT NULL, save TEXT NOT NULL)');
        $db->exec('CREATE UNIQUE INDEX IF NOT EXISTS save_bak_day ON save_bak(uid, day, kind)');
        $db->exec('CREATE TABLE IF NOT EXISTS chars (uid INTEGER NOT NULL, hero TEXT NOT NULL, save TEXT NOT NULL, save_t INTEGER, PRIMARY KEY (uid, hero))');
        $db->exec('PRAGMA user_version = ' . AOD_SCHEMA);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }
}

// ---- activity: users.seen + the daily activity log, written at most once a minute per player ----
const AOD_SEEN_EVERY = 60;    // seconds between writes
const AOD_SESSION_GAP = 300;  // a longer silence ends a play session (the next activity starts a new one)
function aod_touch(int $uid, ?int $seen, bool $force = false): void
{
    $now = time();
    if (!$force && $seen !== null && $now - $seen < AOD_SEEN_EVERY) return;
    $db = aod_db();
    $db->prepare('UPDATE users SET seen = ? WHERE id = ?')->execute([$now, $uid]);
    $gap = $seen === null ? PHP_INT_MAX : $now - $seen;
    $day = intdiv($now, 86400);
    $new = $gap > AOD_SESSION_GAP;
    $secs = $new ? 0 : max(0, $gap);
    $db->prepare('INSERT INTO activity (uid, day, secs, n) VALUES (?, ?, ?, ?) ON CONFLICT(uid, day) DO UPDATE SET secs = secs + excluded.secs, n = n + excluded.n')
        ->execute([$uid, $day, $secs, $new ? 1 : 0]);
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
    $db->prepare('DELETE FROM activity WHERE day < ?')->execute([intdiv(time(), 86400) - 60]);
    $db->exec('DELETE FROM gm_log WHERE id <= (SELECT MAX(id) FROM gm_log) - 3000');
    aod_db_backup();
}

// ---- backups ----
const AOD_BAK_DAYS = 14;   // per-hero copies in save_bak
const AOD_DB_COPIES = 7;   // whole-database copies in data/backups (one per day)

// A copy of one hero's current save in save_bak. kind 'day' keeps one per UTC day (the first one wins);
// 'reset' and 'restore' keep the newest per day.
function aod_save_backup(PDO $db, int $uid, string $kind): void
{
    $day = intdiv(time(), 86400);
    if ($kind === 'day') { // cheap check first: most saves find today's copy already made
        $q = $db->prepare("SELECT 1 FROM save_bak WHERE uid = ? AND day = ? AND kind = 'day'");
        $q->execute([$uid, $day]);
        if ($q->fetchColumn()) return;
    }
    $verb = $kind === 'day' ? 'INSERT OR IGNORE' : 'INSERT OR REPLACE';
    $db->prepare("$verb INTO save_bak (uid, day, kind, t, save) SELECT id, ?, ?, COALESCE(save_t, ?), save FROM users WHERE id = ? AND save IS NOT NULL")
        ->execute([$day, $kind, time(), $uid]);
    $db->prepare('DELETE FROM save_bak WHERE uid = ? AND day < ?')->execute([$uid, $day - AOD_BAK_DAYS]);
}

// Once a day, a consistent copy of the whole database (VACUUM INTO) in data/backups/aod-YYYY-MM-DD.sqlite;
// the newest AOD_DB_COPIES are kept. Download one from the hosting file manager to keep it somewhere safe.
function aod_db_backup(): void
{
    $dir = aod_dir() . '/backups';
    $f = $dir . '/aod-' . gmdate('Y-m-d') . '.sqlite';
    if (file_exists($f)) return;
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    $lk = @fopen($dir . '/backup.lock', 'c');
    if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return;
    try {
        if (!file_exists($f)) aod_db()->exec('VACUUM INTO ' . aod_db()->quote($f));
        $all = glob($dir . '/aod-*.sqlite') ?: [];
        sort($all);
        foreach (array_slice($all, 0, max(0, count($all) - AOD_DB_COPIES)) as $old) @unlink($old);
    } catch (Throwable $e) {
        error_log('aod backup: ' . $e->getMessage());
    } finally {
        flock($lk, LOCK_UN); fclose($lk);
    }
}

// The newest game window to log in or resume owns the save: only it may write (see auth.php 'save').
function aod_claim_save(int $uid): array
{
    $own = bin2hex(random_bytes(8));
    $db = aod_db();
    $db->prepare('UPDATE users SET save_own = ? WHERE id = ?')->execute([$own, $uid]);
    $q = $db->prepare('SELECT save_rev FROM users WHERE id = ?');
    $q->execute([$uid]);
    return ['own' => $own, 'rev' => (int)$q->fetchColumn()];
}

// ---- the realm relay files (data/realms/rN.json, written by api.php), read and written here for the game master ----
// Game master commands for a player who is in the game (teleport, reset notice, heal, gift) are put straight into the
// player's realm as an event from the server: api.php marks such events {g:1} when it hands them out and drops any
// player-sent event whose type starts with 'gm', so a player cannot forge them (js/main.js only obeys g:1 events).
const AOD_REALM_ALIVE = 12.0;   // same as api.php TIMEOUT: a player silent longer has left the realm
function aod_realm_files(): array
{
    $out = [];
    foreach (glob(aod_dir() . '/realms/r*.json') ?: [] as $f) if (preg_match('/r(\d+)\.json$/', $f, $m)) $out[(int)$m[1]] = $f;
    ksort($out);
    return $out;
}
// every player in the game now: pid -> {realm, x, y, z, zn, lv, name}
function aod_realm_players(): array
{
    $now = microtime(true); $out = [];
    foreach (aod_realm_files() as $n => $f) {
        $fp = @fopen($f, 'r');
        if (!$fp) continue;
        flock($fp, LOCK_SH);
        $d = json_decode(stream_get_contents($fp) ?: '', true);
        flock($fp, LOCK_UN); fclose($fp);
        if (!is_array($d) || !is_array($d['p'] ?? null)) continue;
        foreach ($d['p'] as $pid => $p) {
            if (!is_array($p) || $now - (float)($p['t'] ?? 0) > AOD_REALM_ALIVE) continue;
            $s = is_array($p['s'] ?? null) ? $p['s'] : [];
            $num = fn($v) => is_numeric($v) && is_finite((float)$v) ? round((float)$v, 2) : 0.0;
            $out[(string)$pid] = ['realm' => $n, 'x' => $num($p['x'] ?? 0), 'y' => $num($s['y'] ?? 40), 'z' => $num($p['z'] ?? 0),
                'zn' => is_numeric($p['zn'] ?? null) ? (int)$p['zn'] : null, 'lv' => (int)($p['lv'] ?? 1), 'name' => (string)($p['nm'] ?? '')];
        }
    }
    return $out;
}
// Puts a server event for one player into their realm. Returns false when the player is not in the game.
function aod_realm_push(string $pid, array $d, string $from): bool
{
    $at = aod_realm_players()[$pid] ?? null;
    if (!$at) return false;
    $f = aod_dir() . '/realms/r' . $at['realm'] . '.json';
    $fp = @fopen($f, 'c+');
    if (!$fp) return false;
    flock($fp, LOCK_EX);
    $r = json_decode(stream_get_contents($fp) ?: '', true);
    $ok = is_array($r) && isset($r['p'][$pid]) && microtime(true) - (float)($r['p'][$pid]['t'] ?? 0) <= AOD_REALM_ALIVE;
    if ($ok) {
        $r['ev'][] = ['n' => ++$r['seq'], 'f' => $from, 'd' => $d, 'k' => 'u', 'to' => $pid, 'g' => 1];
        if (count($r['ev']) > 400) $r['ev'] = array_slice($r['ev'], -400);
        $j = json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        ftruncate($fp, 0); rewind($fp); fwrite($fp, $j); fflush($fp);
    }
    flock($fp, LOCK_UN); fclose($fp);
    return $ok;
}

// Looks up a session token. Returns the user row (without password/save) or null.
function aod_session(?string $token, bool $touch = true): ?array
{
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/', $token)) return null;
    $db = aod_db();
    $th = aod_th($token);
    $q = $db->prepare("SELECT s.expires, u.id, u.name, u.lname, u.conn, u.realm, u.realm_t, u.seen FROM sessions s JOIN users u ON u.id = s.uid WHERE s.th = ? AND u.status = 'ok'");
    $q->execute([$th]);
    $r = $q->fetch();
    if (!$r || $r['expires'] < time()) return null;
    if ($touch && $r['expires'] < time() + AOD_TOKEN_DAYS * 86400 - 3600) {
        $db->prepare('UPDATE sessions SET expires = ? WHERE th = ?')->execute([time() + AOD_TOKEN_DAYS * 86400, $th]);
    }
    if ($touch) aod_touch((int)$r['id'], $r['seen'] === null ? null : (int)$r['seen']);
    $r['th'] = $th;
    return $r;
}

function aod_new_session(int $uid): string
{
    $token = bin2hex(random_bytes(32));
    aod_db()->prepare('INSERT INTO sessions (th, uid, created, expires) VALUES (?, ?, ?, ?)')
        ->execute([aod_th($token), $uid, time(), time() + AOD_TOKEN_DAYS * 86400]);
    $q = aod_db()->prepare('SELECT seen FROM users WHERE id = ?');
    $q->execute([$uid]);
    $seen = $q->fetchColumn();
    aod_touch($uid, $seen === null || $seen === false ? null : (int)$seen, true);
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
