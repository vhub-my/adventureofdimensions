<?php
// Adventure of Dimensions — accounts and cloud saves.
// POST a JSON object; responds with JSON. See the PROTOCOL block at the top of api.php.
//   {a:'register', user, pass}       -> {ok, token, user}            | {err:'taken'|'baduser'|'badpass'|'limit'}
//   {a:'login', user, pass}          -> {ok, token, user, save, own, rev} | {err:'wrong'|'limit'}
//   {a:'session', token}             -> {ok, user, save, own, rev}   | {err:'expired'}
//   {a:'save', token, save, own?}    -> {ok, rev}                    | {err:'expired'|'big'|'badsave'|'stale', by?:'gm'|'gmreset'}
//   {a:'reset', token, pass}         -> {ok, rev}                    | {err:'wrong'|'limit'|'expired'}
//   own: login and session hand this game window the right to write the save (the newest window wins). A save
//   with an older own gets 'stale' and changes nothing, so a phone left in the background cannot overwrite the
//   progress made on another device. rev counts writes; the game keeps it with its local copy (see main.js pickSave).
//   Characters: an account keeps one character per hero. login and session also return chars:
//   [{hero, active: 1|0, t, s: summary (server/gm.php aod_summary: lv, co, it, jo, st, ...)}], newest first.
//   {a:'chars', token}               -> {ok, chars}
//   {a:'switch', token, own, hero}   -> {ok, save, own, rev, chars} | {err:'expired'|'stale'|'nochar'|'bad'}
//        parks the character being played and brings back the one of that hero; hero '' = start a new one
//        (save null). A save whose hero already waits among the parked characters is refused ('dupchar').
//   {a:'logout', token}              -> {ok}
//   {a:'password', token, old, new}  -> {ok}                         | {err:'wrong'|'badpass'|'limit'|'expired'}
//   Game master only (else {err:'denied'}): pending, approve, reject, and the account control panel
//   gm_overview, gm_player, gm_act, gm_where (see server/gm.php).

declare(strict_types=1);
require __DIR__ . '/server/lib.php';
require __DIR__ . '/server/gm.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') aod_out(['err' => 'method']);
$in = aod_input(AOD_SAVE_MAX * 2 + 4096);
$a = $in['a'] ?? '';

// every character of an account, the one being played first, then the newest
function aod_chars(PDO $db, int $uid): array
{
    $out = [];
    $q = $db->prepare('SELECT save, save_t FROM users WHERE id = ?');
    $q->execute([$uid]);
    $r = $q->fetch();
    if ($r && $r['save']) { $sv = json_decode($r['save'], true); if (is_array($sv) && is_string($sv['hero'] ?? null)) $out[] = ['hero' => $sv['hero'], 'active' => 1, 't' => (int)$r['save_t'], 's' => aod_summary($sv)]; }
    $q = $db->prepare('SELECT hero, save, save_t FROM chars WHERE uid = ? ORDER BY save_t DESC');
    $q->execute([$uid]);
    foreach ($q->fetchAll() as $c) { $sv = json_decode($c['save'], true); if (is_array($sv)) $out[] = ['hero' => $c['hero'], 'active' => 0, 't' => (int)$c['save_t'], 's' => aod_summary($sv)]; }
    foreach ($out as &$c) unset($c['s']['nm']);
    return $out;
}

function valid_user($u): bool { return is_string($u) && preg_match('/^[A-Za-z0-9_]{3,16}$/', $u) === 1; }
function valid_pass($p): bool { return is_string($p) && strlen($p) >= 6 && strlen($p) <= 64 && mb_check_encoding($p, 'UTF-8'); }
function hash_pass(string $p): string
{
    return defined('PASSWORD_ARGON2ID') ? password_hash($p, PASSWORD_ARGON2ID) : password_hash($p, PASSWORD_DEFAULT);
}
// Failed password attempts are limited per username and per IP.
function limited(string $lname): bool
{
    return aod_hits('lf:u:' . $lname, AOD_FAIL_WINDOW) >= AOD_FAIL_USER
        || aod_hits('lf:ip:' . aod_ip(), AOD_FAIL_WINDOW) >= AOD_FAIL_IP;
}
function failed(string $lname): void { aod_hit('lf:u:' . $lname); aod_hit('lf:ip:' . aod_ip()); }
// Checks a password; also used for nonexistent users so timing does not reveal which names exist.
function check_pass(?string $hash, string $p): bool
{
    if ($hash === null) {
        // a real hash made once with the current algorithm, so the verify costs the same time
        $f = aod_dir() . '/dummy.hash';
        $dummy = @file_get_contents($f);
        if (!$dummy || !password_get_info($dummy)['algo']) { $dummy = hash_pass(bin2hex(random_bytes(8))); @file_put_contents($f, $dummy); }
        password_verify($p, $dummy);
        return false;
    }
    $ok = password_verify($p, $hash);
    return $ok && $hash !== null;
}
function rehash_if_needed(int $uid, string $hash, string $p): void
{
    $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
    if (password_needs_rehash($hash, $algo)) aod_db()->prepare('UPDATE users SET pass = ? WHERE id = ?')->execute([hash_pass($p), $uid]);
}

try {
    $db = aod_db();
    aod_gc();
    switch ($a) {
        case 'register': {
            $u = $in['user'] ?? null; $p = $in['pass'] ?? null;
            if (!valid_user($u)) aod_out(['err' => 'baduser']);
            if (!valid_pass($p)) aod_out(['err' => 'badpass']);
            if (aod_hits('reg:ip:' . aod_ip(), 3600) >= AOD_REG_IP) aod_out(['err' => 'limit']);
            $lname = strtolower($u);
            $hash = hash_pass($p);
            $status = AOD_APPROVAL && !aod_is_admin($lname) ? 'pending' : 'ok';
            if ($status === 'pending' && (int)$db->query("SELECT COUNT(*) FROM users WHERE status = 'pending'")->fetchColumn() >= AOD_PENDING_MAX) aod_out(['err' => 'full']);
            try {
                $db->prepare('INSERT INTO users (name, lname, pass, created, status) VALUES (?, ?, ?, ?, ?)')->execute([$u, $lname, $hash, time(), $status]);
            } catch (PDOException $e) {
                aod_out(['err' => 'taken']); // UNIQUE(lname)
            }
            aod_hit('reg:ip:' . aod_ip());
            $uid = (int)$db->lastInsertId();
            if ($status === 'pending') aod_out(['err' => 'pending', 'user' => $u]);
            aod_out(['ok' => 1, 'token' => aod_new_session($uid), 'user' => $u, 'pid' => aod_pid($uid), 'test' => aod_is_admin($lname)]);
        }
        case 'login': {
            $u = $in['user'] ?? null; $p = $in['pass'] ?? null;
            if (!is_string($u) || !is_string($p) || strlen($u) > 32 || strlen($p) > 128) aod_out(['err' => 'wrong']);
            $lname = strtolower($u);
            if (limited($lname)) aod_out(['err' => 'limit']);
            $q = $db->prepare('SELECT id, name, pass, save, status FROM users WHERE lname = ?');
            $q->execute([$lname]);
            $r = $q->fetch() ?: null;
            if (!check_pass($r['pass'] ?? null, $p)) { failed($lname); aod_out(['err' => 'wrong']); }
            if ($r['status'] === 'suspended') aod_out(['err' => 'suspended']);
            if ($r['status'] !== 'ok') aod_out(['err' => 'pending']);
            rehash_if_needed((int)$r['id'], $r['pass'], $p);
            aod_out(['ok' => 1, 'token' => aod_new_session((int)$r['id']), 'user' => $r['name'], 'pid' => aod_pid((int)$r['id']), 'save' => $r['save'], 'test' => aod_is_admin($lname), 'chars' => aod_chars($db, (int)$r['id'])] + aod_claim_save((int)$r['id']));
        }
        case 'session': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $q = $db->prepare('SELECT save FROM users WHERE id = ?');
            $q->execute([$s['id']]);
            aod_out(['ok' => 1, 'user' => $s['name'], 'pid' => aod_pid((int)$s['id']), 'save' => $q->fetchColumn() ?: null, 'test' => aod_is_admin($s['lname']), 'chars' => aod_chars($db, (int)$s['id'])] + aod_claim_save((int)$s['id']));
        }
        case 'save': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $save = $in['save'] ?? null;
            if (!is_string($save) || $save === '') aod_out(['err' => 'badsave']);
            if (strlen($save) > AOD_SAVE_MAX) aod_out(['err' => 'big']);
            $sv = json_decode($save, true);
            if (!is_array($sv)) aod_out(['err' => 'badsave']);
            // keep the previous save as a backup; summ is the small summary the game master's player list reads
            $summ = json_encode(aod_summary($sv), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $q = $db->prepare('SELECT 1 FROM chars WHERE uid = ? AND hero = ?');
            $q->execute([(int)$s['id'], is_string($sv['hero'] ?? null) ? $sv['hero'] : '']);
            if ($q->fetchColumn()) aod_out(['err' => 'dupchar']); // that hero is one of the account's other characters
            $own = $in['own'] ?? null; // (a game page from before 'own' existed sends none and is let through)
            $uid = (int)$s['id'];
            $db->exec('BEGIN IMMEDIATE');
            try {
                $q = $db->prepare('SELECT save_own FROM users WHERE id = ?');
                $q->execute([$uid]);
                $cur = $q->fetchColumn();
                if (is_string($own) && is_string($cur) && !hash_equals($cur, $own)) {
                    $db->exec('ROLLBACK');
                    // the game master changed this hero (server/gm.php sets an owner starting 'gm': 'gmr' = reset to level 1)
                    aod_out(['err' => 'stale'] + (str_starts_with($cur, 'gmr') ? ['by' => 'gmreset'] : (str_starts_with($cur, 'gm') ? ['by' => 'gm'] : [])));
                }
                aod_save_backup($db, $uid, 'day'); // the first save of a day keeps a copy of the hero as it was
                $db->prepare('UPDATE users SET save_prev = save, save_prev_t = save_t, save = ?, save_t = ?, summ = ?, save_rev = save_rev + 1 WHERE id = ?')->execute([$save, time(), $summ, $uid]);
                $q = $db->prepare('SELECT save_rev FROM users WHERE id = ?');
                $q->execute([$uid]);
                $rev = (int)$q->fetchColumn();
                $db->exec('COMMIT');
            } catch (Throwable $e) {
                try { $db->exec('ROLLBACK'); } catch (Throwable $e2) { /* not in a transaction */ }
                throw $e;
            }
            aod_out(['ok' => 1, 'rev' => $rev]);
        }
        case 'chars': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            aod_out(['ok' => 1, 'chars' => aod_chars($db, (int)$s['id'])]);
        }
        case 'switch': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $hero = $in['hero'] ?? '';
            if (!is_string($hero) || !preg_match('/^[a-z]{0,16}$/', $hero)) aod_out(['err' => 'bad']);
            $uid = (int)$s['id']; $own = $in['own'] ?? null;
            $db->exec('BEGIN IMMEDIATE');
            try {
                $q = $db->prepare('SELECT save, save_t, save_own FROM users WHERE id = ?');
                $q->execute([$uid]);
                $u = $q->fetch();
                if (is_string($own) && is_string($u['save_own']) && !hash_equals($u['save_own'], $own)) { $db->exec('ROLLBACK'); aod_out(['err' => 'stale']); }
                $cur = $u['save'] ? json_decode($u['save'], true) : null;
                $curHero = is_array($cur) && is_string($cur['hero'] ?? null) ? $cur['hero'] : '';
                if ($hero !== '' && $hero === $curHero) { $db->exec('ROLLBACK'); aod_out(['ok' => 1, 'save' => $u['save'], 'chars' => aod_chars($db, $uid)] + aod_claim_save($uid)); }
                $next = null; $nextT = null;
                if ($hero !== '') {
                    $q = $db->prepare('SELECT save, save_t FROM chars WHERE uid = ? AND hero = ?');
                    $q->execute([$uid, $hero]);
                    $c = $q->fetch();
                    if (!$c) { $db->exec('ROLLBACK'); aod_out(['err' => 'nochar']); }
                    $next = $c['save']; $nextT = (int)$c['save_t'];
                    $db->prepare('DELETE FROM chars WHERE uid = ? AND hero = ?')->execute([$uid, $hero]);
                }
                if ($curHero !== '') { // park the character being played (a copy also goes to the backups)
                    aod_save_backup($db, $uid, 'switch');
                    $db->prepare('INSERT OR REPLACE INTO chars (uid, hero, save, save_t) VALUES (?, ?, ?, ?)')->execute([$uid, $curHero, $u['save'], $u['save_t'] ?? time()]);
                }
                $summ = $next ? json_encode(aod_summary(json_decode($next, true) ?: []), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null;
                $db->prepare('UPDATE users SET save = ?, save_t = ?, summ = ?, save_rev = save_rev + 1 WHERE id = ?')->execute([$next, $nextT ?? time(), $summ, $uid]);
                $db->exec('COMMIT');
            } catch (Throwable $e) {
                try { $db->exec('ROLLBACK'); } catch (Throwable $e2) { /* not in a transaction */ }
                throw $e;
            }
            aod_out(['ok' => 1, 'save' => $next, 'chars' => aod_chars($db, $uid)] + aod_claim_save($uid));
        }
        case 'reset': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $p = $in['pass'] ?? '';
            if (limited($s['lname'])) aod_out(['err' => 'limit']);
            $q = $db->prepare('SELECT pass FROM users WHERE id = ?');
            $q->execute([$s['id']]);
            if (!is_string($p) || !check_pass($q->fetchColumn() ?: null, $p)) { failed($s['lname']); aod_out(['err' => 'wrong']); }
            // the old save stays in save_prev and save_bak as a backup (the game master can restore it)
            aod_save_backup($db, (int)$s['id'], 'reset');
            $db->prepare('UPDATE users SET save_prev = COALESCE(save, save_prev), save_prev_t = COALESCE(save_t, save_prev_t), save = NULL, summ = NULL, save_t = ?, save_rev = save_rev + 1 WHERE id = ?')->execute([time(), $s['id']]);
            $q = $db->prepare('SELECT save_rev FROM users WHERE id = ?');
            $q->execute([$s['id']]);
            aod_out(['ok' => 1, 'rev' => (int)$q->fetchColumn()]);
        }
        case 'logout': {
            $t = $in['token'] ?? null;
            if (is_string($t)) $db->prepare('DELETE FROM sessions WHERE th = ?')->execute([aod_th($t)]);
            aod_out(['ok' => 1]);
        }
        case 'password': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $old = $in['old'] ?? ''; $new = $in['new'] ?? null;
            if (!valid_pass($new)) aod_out(['err' => 'badpass']);
            if (limited($s['lname'])) aod_out(['err' => 'limit']);
            $q = $db->prepare('SELECT pass FROM users WHERE id = ?');
            $q->execute([$s['id']]);
            if (!is_string($old) || !check_pass($q->fetchColumn() ?: null, $old)) { failed($s['lname']); aod_out(['err' => 'wrong']); }
            $db->prepare('UPDATE users SET pass = ? WHERE id = ?')->execute([hash_pass($new), $s['id']]);
            // sign out every other device
            $db->prepare('DELETE FROM sessions WHERE uid = ? AND th <> ?')->execute([$s['id'], $s['th']]);
            aod_out(['ok' => 1]);
        }
        // ---- game master: approve or reject new accounts
        case 'pending': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            if (!aod_is_admin($s['lname'])) aod_out(['err' => 'denied']);
            $rows = $db->query("SELECT name, created FROM users WHERE status = 'pending' ORDER BY created LIMIT 100")->fetchAll();
            aod_out(['ok' => 1, 'list' => array_map(fn($r) => ['user' => $r['name'], 't' => (int)$r['created']], $rows)]);
        }
        case 'approve':
        case 'reject': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            if (!aod_is_admin($s['lname'])) aod_out(['err' => 'denied']);
            $u = $in['user'] ?? null;
            if (!valid_user($u)) aod_out(['err' => 'baduser']);
            if ($a === 'approve') $q = $db->prepare("UPDATE users SET status = 'ok' WHERE lname = ? AND status = 'pending'");
            else $q = $db->prepare("DELETE FROM users WHERE lname = ? AND status = 'pending'"); // the name becomes free again
            $q->execute([strtolower($u)]);
            if ($q->rowCount()) aod_gm_log($db, $s['name'], $a, $u);
            aod_out(['ok' => 1, 'n' => $q->rowCount()]);
        }
        // ---- game master: account control panel (server/gm.php checks the admin session itself)
        case 'gm_overview':
        case 'gm_player':
        case 'gm_act':
        case 'gm_where':
            aod_gm($a, $in, $db);
        default:
            aod_out(['err' => 'bad']);
    }
} catch (Throwable $e) {
    error_log('auth.php: ' . $e->getMessage());
    aod_out(['err' => 'server']);
}
