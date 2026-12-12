<?php
/* Adventure of Dimensions — shared-world realm relay.
 *
 * ============================================================================================
 * PROTOCOL
 * ============================================================================================
 * Everything is POST with a JSON body (send Content-Type: text/plain to avoid a CORS preflight);
 * every response is JSON with Cache-Control: no-store. Server data (SQLite DB, realm files,
 * locks) lives in data/ (or $AOD_DATA), which carries .htaccess "Require all denied" + an empty
 * index.html, so LiteSpeed/Apache never serve it. server/lib.php holds the shared helpers.
 *
 * ACCOUNTS — auth.php  {a: ...}
 *   register {user, pass}        -> {ok, token, user, pid} | {err:'taken'|'baduser'|'badpass'|'limit'}
 *   login    {user, pass}        -> {ok, token, user, pid, save: string|null} | {err:'wrong'|'limit'}
 *   session  {token}             -> {ok, user, pid, save} | {err:'expired'}
 *   save     {token, save, own}  -> {ok, rev} | {err:'expired'|'big'|'badsave'|'stale'}   (save = JSON string,
 *                                   <= 1 MB; the previous save is kept in users.save_prev, a daily copy in save_bak;
 *                                   'stale': a newer login/session owns the save, see auth.php)
 *   reset    {token, pass}       -> {ok} | {err:'wrong'|'limit'|'expired'}   (deletes the save; old one -> backup)
 *   logout   {token}             -> {ok}
 *   password {token, old, new}   -> {ok} | {err:'wrong'|'badpass'|'limit'|'expired'} (signs out other devices)
 *   Usernames 3-16 [A-Za-z0-9_], unique case-insensitively. Passwords 6-64 chars, stored with
 *   password_hash (argon2id). Tokens: 32 random bytes (hex); only sha256(token) is stored; they
 *   live 30 days from last use. Failed password checks are limited to 8 per username and 30 per
 *   IP per 10 minutes; registrations to 20 per IP per hour ('limit').
 *
 * REALMS — api.php
 *   The shared world is split into realms (channels) of at most 16 players. Player ids (pid) are
 *   stable per account ("p" + base36 user id). The player name always comes from the account.
 *
 *   JOIN  {join:1, token, s: state, realm?: n, wv?: n}
 *     wv = the client's world layout version (js/world/layout.js WORLD_VERSION; 5 when missing). A realm holds one
 *     world version at a time: players on another version never share it (their positions would not match).
 *     -> {ok, realm, pid, c, name, n, p, ev:[], r, party, inv}  | {err:'auth'|'full'}
 *     Puts you in the requested realm if it has room, else back in the realm you are still listed
 *     in (page reload), else the fullest realm with room, else a new realm ('full' only when the
 *     server-wide realm cap is reached or a requested realm is full). `c` is this connection's id.
 *     One connection per account: joining kicks any older connection of the same account.
 *
 *   POLL  {token, pid, c, realm, since: n, s: state, ev: [...], party?: {...}}   (~4-5 Hz)
 *     -> {ok, n, p: {pid: state}, ev: [{f: pid, d}], party, inv, r?, pe?}
 *        | {err:'kicked'} (account connected elsewhere: stop, do not rejoin)
 *        | {err:'rejoin'} (timed out / realm recycled: send JOIN again)  | {err:'auth'}
 *     state: any small object (<= 20 KB); the server uses x, z (position), zn (zone), lv (level),
 *       h (hero) and overwrites n (name) with the account name.
 *     p:   states of players within 150 blocks (x/z) of me plus all my party members wherever they
 *          are (never me).
 *     r:   roster of the whole realm {pid: [name, level, hero, zone]} (including me), sent on join
 *          and then at most every 3 s.
 *     n:   last event number; send it back as `since`.
 *     ev (client -> server), at most 80 per poll, each <= 2 KB ('rtc' <= 8 KB):
 *       plain object                -> scope 'near': players within 150 blocks of the sender's
 *                                      position at send time
 *       {to:'near'|'party'|'all'|<pid>, d:{...}} -> that scope ('party' = my party at send time)
 *       {t:'chat', ch:'say'|'party'|'world', m}   (plain or wrapped; the scope comes from ch:
 *          say=near, party=party, world=all). The server strips control characters, caps m at
 *          160 chars, replaces bad words / links / e-mails / phone numbers with ***, rate-limits
 *          (5 per 10 s) and delivers d = {t:'chat', ch, m, name, from: pid, ts: ms} — the sender
 *          receives its own chat back (filtered) too.
 *       {to:<pid>, d:{t:'rtc', ...}}  voice signalling; only delivered between members of the
 *          same party (dropped otherwise).
 *     ev (server -> client): [{f: sender pid, d, g?}] new since `since`, not my own (except chat).
 *       g:1 marks a game master command put into the realm by the server (server/gm.php: d.t = 'gmtp' | 'gmreset' |
 *       'gmheal' | 'gmgift'); events whose type starts with 'gm' sent by players are dropped, so only g:1 ones exist.
 *     party ops (optional `party` in the POST):
 *       {a:'invite', pid} | {a:'accept', id} | {a:'decline', id} | {a:'leave'} | {a:'kick', pid}
 *       Max 4 members; the leader is the player who sent the first accepted invite; leadership
 *       passes to the next member on leave/timeout; a party of one disbands. Only the leader may
 *       kick. Invites expire after 60 s. Accepting while in another party leaves that party.
 *       pe: error of this poll's party op: 'nobody'|'self'|'already'|'partyfull'|'gone'|'notleader'.
 *     party: {id, leader, members:[pid], names:{pid: name}} | null
 *     inv:   [{id, from: pid, name}] pending invites to me
 *   LEAVE {leave:1, token, pid, c, realm} -> {ok}
 *   Players silent for 12 s are dropped (and leave their party).
 *
 * Storage: one JSON file per realm (data/realms/rN.json) guarded by flock; event log trimmed to
 * 400; joins are serialised by data/realms/join.lock. SQLite is only touched on join, on the
 * rare 'rejoin'/'kicked' check, and once a minute per player to re-validate the session.
 * ============================================================================================
 */

declare(strict_types=1);
require __DIR__ . '/server/lib.php';

const REALM_MAX   = 16;
const MAX_REALMS  = 60;
const TIMEOUT     = 12.0;
const PARTY_GRACE = 150.0; // a party member whose phone locked keeps their place this long (shown as away)
const NEAR        = 150.0;
const EV_CAP      = 400;
const ROSTER_EVERY = 3.0;
const PARTY_MAX   = 5;
const INVITE_TTL  = 60.0;
const RECHECK     = 60.0;   // re-validate a player's session token this often

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') aod_out(['err' => 'method']);
$in = aod_input(200000);
$now = microtime(true);
$token = $in['token'] ?? null;
if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/', $token)) aod_out(['err' => 'auth']);
$th = aod_th($token);

function realm_path(int $n): string { return aod_dir() . '/realms/r' . $n . '.json'; }

function realm_open(int $n, bool $create)
{
    $f = realm_path($n);
    if (!$create && !file_exists($f)) return [null, null];
    $fp = @fopen($f, 'c+');
    if (!$fp) aod_out(['err' => 'io']);
    flock($fp, LOCK_EX);
    $txt = stream_get_contents($fp);
    $d = $txt ? json_decode($txt, true) : null;
    if (!is_array($d) || !isset($d['p'])) $d = ['seq' => 0, 'nid' => 0, 'p' => [], 'ev' => [], 'pt' => [], 'inv' => []];
    return [$fp, $d];
}
function realm_close($fp, ?array $d): void
{
    if ($d !== null) {
        $j = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        ftruncate($fp, 0); rewind($fp); fwrite($fp, $j); fflush($fp);
    }
    flock($fp, LOCK_UN); fclose($fp);
}

// ---- party helpers -------------------------------------------------------------------------
function leave_party(array &$d, string $pid): void
{
    $id = $d['p'][$pid]['pty'] ?? null;
    if ($id !== null && isset($d['pt'][$id])) {
        $P = &$d['pt'][$id];
        $P['members'] = array_values(array_filter($P['members'], fn($m) => $m !== $pid));
        if (count($P['members']) <= 1) {
            foreach ($P['members'] as $m) if (isset($d['p'][$m])) $d['p'][$m]['pty'] = null;
            unset($P);
            unset($d['pt'][$id]);
        } elseif ($P['leader'] === $pid) {
            $P['leader'] = $P['members'][0];
        }
        unset($P);
    }
    if (isset($d['p'][$pid])) $d['p'][$pid]['pty'] = null;
}
function drop_player(array &$d, string $pid): void
{
    leave_party($d, $pid);
    $d['inv'] = array_values(array_filter($d['inv'], fn($v) => $v['from'] !== $pid && $v['to'] !== $pid));
    unset($d['p'][$pid]);
}
function purge(array &$d, float $now): void
{
    foreach ($d['p'] as $k => $v) if ($now - $v['t'] > (($v['pty'] ?? null) !== null ? PARTY_GRACE : TIMEOUT)) drop_player($d, (string)$k);
    $d['inv'] = array_values(array_filter($d['inv'], fn($v) => $now - $v['t'] < INVITE_TTL));
    // a leader whose phone went to sleep hands the lead (and so the party boss) to a member who is still here
    foreach ($d['pt'] as &$T) {
        $L = $T['leader'];
        if ($now - ($d['p'][$L]['t'] ?? 0) <= TIMEOUT) continue;
        foreach ($T['members'] as $m) if ($now - ($d['p'][$m]['t'] ?? 0) <= TIMEOUT) { $T['leader'] = $m; break; }
    }
    unset($T);
}
function party_view(array $d, string $pid): ?array
{
    $id = $d['p'][$pid]['pty'] ?? null;
    if ($id === null || !isset($d['pt'][$id])) return null;
    $P = $d['pt'][$id];
    $names = [];
    $away = []; $now = microtime(true);
    foreach ($P['members'] as $m) { $names[$m] = $d['p'][$m]['nm'] ?? '?'; if ($now - ($d['p'][$m]['t'] ?? 0) > TIMEOUT) $away[] = $m; }
    return ['id' => $id, 'leader' => $P['leader'], 'members' => $P['members'], 'names' => $names, 'away' => $away];
}
function party_op(array &$d, string $me, $op, float $now): ?string
{
    if (!is_array($op)) return null;
    $a = $op['a'] ?? '';
    $myParty = $d['p'][$me]['pty'] ?? null;
    switch ($a) {
        case 'invite': {
            $to = $op['pid'] ?? '';
            if (!is_string($to) || !isset($d['p'][$to])) return 'nobody';
            if ($to === $me) return 'self';
            if ($myParty !== null) {
                if (in_array($to, $d['pt'][$myParty]['members'], true)) return 'already';
                if (count($d['pt'][$myParty]['members']) >= PARTY_MAX) return 'partyfull';
            }
            foreach ($d['inv'] as &$v) if ($v['from'] === $me && $v['to'] === $to) { $v['t'] = $now; return null; }
            unset($v);
            $mine = count(array_filter($d['inv'], fn($v) => $v['from'] === $me));
            $theirs = count(array_filter($d['inv'], fn($v) => $v['to'] === $to));
            if ($mine >= 6 || $theirs >= 5) return 'busy';
            $d['inv'][] = ['id' => 'i' . (++$d['nid']), 'from' => $me, 'to' => $to, 'nm' => $d['p'][$me]['nm'], 't' => $now];
            return null;
        }
        case 'accept': case 'decline': {
            $id = $op['id'] ?? '';
            $inv = null;
            foreach ($d['inv'] as $i => $v) if ($v['id'] === $id && $v['to'] === $me) { $inv = $v; array_splice($d['inv'], $i, 1); break; }
            if (!$inv) return 'gone';
            if ($a === 'decline') return null;
            $from = $inv['from'];
            if (!isset($d['p'][$from])) return 'gone';
            $theirs = $d['p'][$from]['pty'] ?? null;
            if ($theirs !== null && $theirs === $myParty) return null;
            if ($theirs !== null && count($d['pt'][$theirs]['members']) >= PARTY_MAX) return 'partyfull';
            leave_party($d, $me);
            $theirs = $d['p'][$from]['pty'] ?? null; // (cannot change by our leaving, but be safe)
            if ($theirs === null) {
                $theirs = 'P' . (++$d['nid']);
                $d['pt'][$theirs] = ['leader' => $from, 'members' => [$from]];
                $d['p'][$from]['pty'] = $theirs;
            }
            $d['pt'][$theirs]['members'][] = $me;
            $d['p'][$me]['pty'] = $theirs;
            // invites from my new party-mates are now moot
            $mem = $d['pt'][$theirs]['members'];
            $d['inv'] = array_values(array_filter($d['inv'], fn($v) => !($v['to'] === $me && in_array($v['from'], $mem, true))));
            return null;
        }
        case 'leave':
            leave_party($d, $me);
            return null;
        case 'kick': {
            $pid = $op['pid'] ?? '';
            if ($myParty === null || $d['pt'][$myParty]['leader'] !== $me) return 'notleader';
            if (!is_string($pid) || $pid === $me || !in_array($pid, $d['pt'][$myParty]['members'], true)) return 'nobody';
            leave_party($d, $pid);
            return null;
        }
    }
    return null;
}

// ---- events --------------------------------------------------------------------------------
function add_events(array &$d, string $me, $list, float $now): void
{
    if (!is_array($list)) return;
    $P = &$d['p'][$me];
    $party = $P['pty'] ?? null;
    $members = $party !== null ? $d['pt'][$party]['members'] : [];
    $rtc = 0;
    foreach (array_slice($list, 0, 80) as $e) {
        if (!is_array($e)) continue;
        $to = 'near';
        if (isset($e['to']) && array_key_exists('d', $e) && !isset($e['t'])) { $to = $e['to']; $e = $e['d']; }
        if (!is_array($e) || !is_string($to)) continue;
        $t = $e['t'] ?? null;
        // game master commands ('gmtp', 'gmreset', ...) only ever come from the server itself (server/gm.php puts them
        // in the realm with g:1); one sent by a player is dropped, so nobody can move or reset another player
        if (is_string($t) && strncasecmp($t, 'gm', 2) === 0) continue;
        if ($t === 'chat') {
            $ch = $e['ch'] ?? 'say';
            if (!in_array($ch, ['say', 'party', 'world'], true)) continue;
            if ($ch === 'party' && $party === null) continue;
            $P['ct'] = array_values(array_filter($P['ct'] ?? [], fn($x) => $now - $x < 10));
            if (count($P['ct']) >= 5) continue;
            $m = aod_clean_text($e['m'] ?? '');
            if ($m === '') continue;
            $P['ct'][] = $now;
            $e = ['t' => 'chat', 'ch' => $ch, 'm' => $m, 'name' => $P['nm'], 'from' => $me, 'ts' => (int)round($now * 1000)];
            $to = ['say' => 'near', 'party' => 'party', 'world' => 'all'][$ch];
        } elseif ($t === 'rtc') {
            // voice signalling only between members of the same party
            if (++$rtc > 4 || !in_array($to, $members, true) || $to === $me) continue;
            if (strlen(json_encode($e)) > 8000) continue;
        } elseif (strlen(json_encode($e)) > 2000) continue;
        $x = ['n' => ++$d['seq'], 'f' => $me, 'd' => $e];
        if ($to === 'near') { $x['k'] = 'n'; $x['x'] = $P['x']; $x['z'] = $P['z']; }
        elseif ($to === 'party') { if (!$members) continue; $x['k'] = 'p'; $x['m'] = $members; }
        elseif ($to === 'all') $x['k'] = 'a';
        elseif (isset($d['p'][$to]) && $to !== $me) { $x['k'] = 'u'; $x['to'] = $to; }
        else { $d['seq']--; continue; }
        if ($t === 'chat') $x['echo'] = 1;
        $d['ev'][] = $x;
    }
    unset($P);
    if (count($d['ev']) > EV_CAP) $d['ev'] = array_slice($d['ev'], -EV_CAP);
}

function sees(array $e, string $me, array $P): bool
{
    if ($e['f'] === $me) return !empty($e['echo']);
    switch ($e['k']) {
        case 'a': return true;
        case 'u': return $e['to'] === $me;
        case 'p': return in_array($me, $e['m'], true);
        case 'n': return abs($e['x'] - $P['x']) <= NEAR && abs($e['z'] - $P['z']) <= NEAR && hypot($e['x'] - $P['x'], $e['z'] - $P['z']) <= NEAR;
    }
    return false;
}

function set_state(array &$P, $s): void
{
    if (!is_array($s) || strlen(json_encode($s)) > 20000) return;
    $s['n'] = $P['nm'];
    $P['s'] = $s;
    $num = fn($v) => is_numeric($v) && is_finite((float)$v) ? (float)$v : 0.0;
    $P['x'] = $num($s['x'] ?? 0); $P['z'] = $num($s['z'] ?? 0);
    $P['lv'] = (int)$num($s['lv'] ?? 1);
    $P['h'] = is_scalar($s['h'] ?? null) ? $s['h'] : null;
    $zn = $s['zn'] ?? null;
    $P['zn'] = is_scalar($zn) ? $zn : null;
}

function reply(array &$d, string $me, int $since, float $now, ?string $pe, bool $roster, int $realm, array $extra = []): array
{
    $P = &$d['p'][$me];
    $party = $P['pty'] ?? null;
    $members = $party !== null ? $d['pt'][$party]['members'] : [];
    $players = [];
    foreach ($d['p'] as $k => $v) {
        $k = (string)$k;
        if ($k === $me || $v['s'] === null || $now - $v['t'] > TIMEOUT) continue;
        if (in_array($k, $members, true) || hypot($v['x'] - $P['x'], $v['z'] - $P['z']) <= NEAR) $players[$k] = $v['s'];
    }
    $ev = [];
    if ($since >= 0) foreach ($d['ev'] as $e) if ($e['n'] > $since && sees($e, $me, $P)) $ev[] = empty($e['g']) ? ['f' => $e['f'], 'd' => $e['d']] : ['f' => $e['f'], 'd' => $e['d'], 'g' => 1];
    $inv = [];
    foreach ($d['inv'] as $v) if ($v['to'] === $me) $inv[] = ['id' => $v['id'], 'from' => $v['from'], 'name' => $v['nm']];
    $o = ['ok' => 1, 'realm' => $realm, 'n' => $d['seq'], 'p' => (object)$players, 'ev' => $ev, 'party' => party_view($d, $me), 'inv' => $inv];
    if ($pe) $o['pe'] = $pe;
    if ($roster || $now - ($P['rt'] ?? 0) >= ROSTER_EVERY) {
        $r = [];
        foreach ($d['p'] as $k => $v) $r[$k] = [$v['nm'], $v['lv'], $v['h'], $v['zn']];
        $o['r'] = $r;
        $P['rt'] = $now;
    }
    unset($P);
    return $o + $extra;
}

// ---- join ----------------------------------------------------------------------------------
function active_count(array $d, float $now, string $except): int
{
    $c = 0;
    foreach ($d['p'] as $k => $v) if ((string)$k !== $except && $now - $v['t'] <= TIMEOUT) $c++;
    return $c;
}

function do_join(array $in, string $th, float $now): void
{
    $u = aod_session($in['token']);
    if (!$u) aod_out(['err' => 'auth']);
    $uid = (int)$u['id'];
    $pid = aod_pid($uid);
    $lk = fopen(aod_dir() . '/realms/join.lock', 'c');
    flock($lk, LOCK_EX);

    // survey realms (shared locks; joins are rare)
    $wv = isset($in['wv']) && is_numeric($in['wv']) ? (int)$in['wv'] : 5;
    $counts = []; $listed = []; $other = [];
    foreach (glob(aod_dir() . '/realms/r*.json') ?: [] as $f) {
        if (!preg_match('/r(\d+)\.json$/', $f, $mm)) continue;
        $n = (int)$mm[1];
        $fp = @fopen($f, 'r');
        if (!$fp) continue;
        flock($fp, LOCK_SH);
        $d = json_decode(stream_get_contents($fp) ?: '', true);
        flock($fp, LOCK_UN); fclose($fp);
        $c = is_array($d) && isset($d['p']) ? active_count($d, $now, $pid) : 0;
        if ($c === 0 && !isset($d['p'][$pid]) && @filemtime($f) < time() - 600) { @unlink($f); continue; }
        if (is_array($d) && isset($d['p'][$pid])) $listed[] = $n;
        if ($c > 0 && (int)($d['wv'] ?? 5) !== $wv) { $other[$n] = 1; continue; } // busy with another world version
        $counts[$n] = $c;
    }
    $want = isset($in['realm']) && is_numeric($in['realm']) ? (int)$in['realm'] : 0;
    if ($want > 0 && isset($other[$want])) $want = 0; // that realm plays another world version: find another
    $realm = 0;
    if ($want > 0) {
        if (($counts[$want] ?? 0) >= REALM_MAX) { flock($lk, LOCK_UN); aod_out(['err' => 'full']); }
        if ($want > MAX_REALMS * 4) { flock($lk, LOCK_UN); aod_out(['err' => 'full']); }
        $realm = $want;
    }
    if (!$realm) foreach ($listed as $n) if (isset($counts[$n]) && $counts[$n] < REALM_MAX) { $realm = $n; break; }
    if (!$realm) {
        $best = -1;
        foreach ($counts as $n => $c) if ($c < REALM_MAX && ($c > $best || ($c === $best && $n < $realm))) { $best = $c; $realm = $n; }
    }
    if (!$realm) {
        if (count($counts) + count($other) >= MAX_REALMS) { flock($lk, LOCK_UN); aod_out(['err' => 'full']); }
        for ($n = 1; isset($counts[$n]) || isset($other[$n]); $n++);
        $realm = $n;
    }
    // one connection per account: remove me from every other realm
    foreach ($listed as $n) if ($n !== $realm) {
        [$fp, $d] = realm_open($n, false);
        if ($fp) { drop_player($d, $pid); realm_close($fp, $d); }
    }
    $c = bin2hex(random_bytes(12));
    [$fp, $d] = realm_open($realm, true);
    purge($d, $now);
    $d['wv'] = $wv;
    $old = $d['p'][$pid] ?? null; // reload within 12 s: keep party
    $d['p'][$pid] = ['t' => $now, 'c' => $c, 'th' => $th, 'uid' => $uid, 'vt' => $now, 'nm' => $u['name'], 's' => null,
        'x' => 0.0, 'z' => 0.0, 'lv' => 1, 'h' => null, 'zn' => null, 'pty' => $old['pty'] ?? null, 'rt' => 0, 'ct' => $old['ct'] ?? []];
    set_state($d['p'][$pid], $in['s'] ?? null);
    $o = reply($d, $pid, $d['seq'], $now, null, true, $realm, ['pid' => $pid, 'c' => $c, 'name' => $u['name']]);
    realm_close($fp, $d);
    aod_db()->prepare('UPDATE users SET conn = ?, realm = ?, realm_t = ? WHERE id = ?')->execute([$c, $realm, time(), $uid]);
    flock($lk, LOCK_UN); fclose($lk);
    aod_out($o);
}

// ---- main ----------------------------------------------------------------------------------
try {
    if (!empty($in['join'])) do_join($in, $th, $now);

    $realm = (int)($in['realm'] ?? 0);
    $pid = $in['pid'] ?? ''; $c = $in['c'] ?? '';
    if ($realm < 1 || !is_string($pid) || !is_string($c) || !preg_match('/^p[0-9a-z]{1,12}$/', $pid)) aod_out(['err' => 'bad']);

    [$fp, $d] = realm_open($realm, false);
    $P = $d['p'][$pid] ?? null;
    if (!$fp || !$P) {
        if ($fp) realm_close($fp, null);
        // not listed: timed out (rejoin) or replaced by a newer connection (kicked)?
        $u = aod_session($token, false);
        if (!$u) aod_out(['err' => 'auth']);
        aod_out(['err' => ($u['conn'] === $c && aod_pid((int)$u['id']) === $pid) ? 'rejoin' : 'kicked']);
    }
    if (!hash_equals($P['c'], $c)) { realm_close($fp, null); aod_out(['err' => 'kicked']); }
    if (!hash_equals($P['th'], $th)) { realm_close($fp, null); aod_out(['err' => 'auth']); }
    if ($now - ($P['vt'] ?? 0) > RECHECK) {
        // the session may have been logged out / password changed elsewhere
        $u = aod_session($token);
        if (!$u || aod_pid((int)$u['id']) !== $pid) { drop_player($d, $pid); realm_close($fp, $d); aod_out(['err' => 'auth']); }
        $d['p'][$pid]['vt'] = $now;
    }

    if (!empty($in['leave'])) { drop_player($d, $pid); realm_close($fp, $d); aod_out(['ok' => 1]); }

    $d['p'][$pid]['t'] = $now;
    purge($d, $now);
    set_state($d['p'][$pid], $in['s'] ?? null);
    $pe = isset($in['party']) ? party_op($d, $pid, $in['party'], $now) : null;
    add_events($d, $pid, $in['ev'] ?? null, $now);
    $since = (int)($in['since'] ?? -1);
    $o = reply($d, $pid, $since, $now, $pe, false, $realm);
    realm_close($fp, $d);
    aod_out($o);
} catch (Throwable $e) {
    error_log('api.php: ' . $e->getMessage());
    aod_out(['err' => 'server']);
}
