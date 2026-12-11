<?php
// Adventure of Dimensions — accounts and cloud saves.
// POST a JSON object; responds with JSON. See the PROTOCOL block at the top of api.php.
//   {a:'register', user, pass}       -> {ok, token, user}            | {err:'taken'|'baduser'|'badpass'|'limit'}
//   {a:'login', user, pass}          -> {ok, token, user, save}      | {err:'wrong'|'limit'}
//   {a:'session', token}             -> {ok, user, save}             | {err:'expired'}
//   {a:'save', token, save}          -> {ok}                         | {err:'expired'|'big'|'badsave'}
//   {a:'reset', token, pass}         -> {ok}                         | {err:'wrong'|'limit'|'expired'}
//   {a:'logout', token}              -> {ok}
//   {a:'password', token, old, new}  -> {ok}                         | {err:'wrong'|'badpass'|'limit'|'expired'}

declare(strict_types=1);
require __DIR__ . '/server/lib.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') aod_out(['err' => 'method']);
$in = aod_input(AOD_SAVE_MAX * 2 + 4096);
$a = $in['a'] ?? '';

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
            if ($r['status'] !== 'ok') aod_out(['err' => 'pending']);
            rehash_if_needed((int)$r['id'], $r['pass'], $p);
            aod_out(['ok' => 1, 'token' => aod_new_session((int)$r['id']), 'user' => $r['name'], 'pid' => aod_pid((int)$r['id']), 'save' => $r['save'], 'test' => aod_is_admin($lname)]);
        }
        case 'session': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $q = $db->prepare('SELECT save FROM users WHERE id = ?');
            $q->execute([$s['id']]);
            aod_out(['ok' => 1, 'user' => $s['name'], 'pid' => aod_pid((int)$s['id']), 'save' => $q->fetchColumn() ?: null, 'test' => aod_is_admin($s['lname'])]);
        }
        case 'save': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $save = $in['save'] ?? null;
            if (!is_string($save) || $save === '') aod_out(['err' => 'badsave']);
            if (strlen($save) > AOD_SAVE_MAX) aod_out(['err' => 'big']);
            if (!is_array(json_decode($save, true))) aod_out(['err' => 'badsave']);
            // keep the previous save as a backup
            $db->prepare('UPDATE users SET save_prev = save, save_prev_t = save_t, save = ?, save_t = ? WHERE id = ?')->execute([$save, time(), $s['id']]);
            aod_out(['ok' => 1]);
        }
        case 'reset': {
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            $p = $in['pass'] ?? '';
            if (limited($s['lname'])) aod_out(['err' => 'limit']);
            $q = $db->prepare('SELECT pass FROM users WHERE id = ?');
            $q->execute([$s['id']]);
            if (!is_string($p) || !check_pass($q->fetchColumn() ?: null, $p)) { failed($s['lname']); aod_out(['err' => 'wrong']); }
            // the old save stays in save_prev as a backup (support can restore it)
            $db->prepare('UPDATE users SET save_prev = COALESCE(save, save_prev), save_prev_t = COALESCE(save_t, save_prev_t), save = NULL, save_t = ? WHERE id = ?')->execute([time(), $s['id']]);
            aod_out(['ok' => 1]);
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
            aod_out(['ok' => 1, 'n' => $q->rowCount()]);
        }
        case 'purge': { // TEMPORARY: one-off wipe of every account but the game master's, and all saves
            $s = aod_session($in['token'] ?? null);
            if (!$s) aod_out(['err' => 'expired']);
            if (!aod_is_admin($s['lname'])) aod_out(['err' => 'denied']);
            if (($in['confirm'] ?? '') !== 'WIPE-ALL-2026-12') aod_out(['err' => 'bad']);
            $keep = array_map('strtolower', AOD_ADMINS);
            $ph = implode(',', array_fill(0, count($keep), '?'));
            $db->beginTransaction();
            $q = $db->prepare("DELETE FROM sessions WHERE uid IN (SELECT id FROM users WHERE lname NOT IN ($ph))"); $q->execute($keep);
            $q = $db->prepare("DELETE FROM users WHERE lname NOT IN ($ph)"); $q->execute($keep); $n = $q->rowCount();
            $q = $db->prepare("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL, save_prev_t = NULL, conn = NULL, realm = NULL, realm_t = NULL WHERE lname IN ($ph)"); $q->execute($keep);
            $db->exec('DELETE FROM hits');
            $db->commit();
            aod_out(['ok' => 1, 'removed' => $n]);
        }
        default:
            aod_out(['err' => 'bad']);
    }
} catch (Throwable $e) {
    error_log('auth.php: ' . $e->getMessage());
    aod_out(['err' => 'server']);
}
