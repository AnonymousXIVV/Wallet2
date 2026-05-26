<?php
declare(strict_types=1);

/**
 * DELETE /api/admin/teams/{id}
 *
 * Default: soft-delete (sets deleted_at) when team has no staff.
 * ?permanent=1: hard-delete only if already soft-deleted.
 */

use CIQ\AuditLog;
use CIQ\Db;
use CIQ\Middleware\AuthGuard;

$actor = AuthGuard::requireAdmin();
$role  = $actor['role'];
$callerOffice = $actor['office_id'] ?? null;

if (!in_array($role, ['Super Admin', 'Office Manager'], true)) {
    ciq_error('forbidden', 'only Super Admin and Office Manager may delete teams', 403);
}
if ($role === 'Office Manager' && $callerOffice === null) {
    ciq_error('forbidden', 'Office Manager account has no office assigned', 403);
}

$teamId = trim((string)($_GET['team_id'] ?? ''));
if ($teamId === '') {
    ciq_error('bad_request', 'team id is required', 400);
}

$permanent = (string)($_GET['permanent'] ?? '') === '1';

$pdo = Db::pdo();

$stmt = $pdo->prepare(
    'SELECT id, office_id, name, deleted_at FROM teams WHERE id = :id LIMIT 1'
);
$stmt->execute([':id' => $teamId]);
$team = $stmt->fetch();
if (!$team) {
    ciq_error('not_found', 'team not found', 404);
}

if ($role === 'Office Manager' && $team['office_id'] !== $callerOffice) {
    ciq_error('forbidden', 'cannot delete teams in another office', 403);
}

$staffCountStmt = $pdo->prepare('SELECT COUNT(*) FROM admins WHERE team_id = :tid');
$staffCountStmt->execute([':tid' => $teamId]);
$staffCount = (int)$staffCountStmt->fetchColumn();

if ($staffCount > 0) {
    ciq_error(
        'conflict',
        sprintf('team still has %d staff member(s); reassign or remove them first', $staffCount),
        409
    );
}

$now = gmdate('Y-m-d\TH:i:s\Z');

if ($permanent) {
    if ($team['deleted_at'] === null) {
        ciq_error('conflict', 'team must be soft-deleted before permanent removal', 409);
    }
    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM teams WHERE id = :id')->execute([':id' => $teamId]);
        AuditLog::record([
            'action'         => 'admin.team_delete',
            'actor_admin_id' => $actor['id'],
            'actor_role'     => $role,
            'before'         => ['id' => $teamId, 'name' => $team['name'], 'permanent' => true],
        ]);
        $pdo->commit();
    } catch (\Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    ciq_json(['deleted' => true, 'team_id' => $teamId, 'permanent' => true]);
}

if ($team['deleted_at'] !== null) {
    ciq_json(['deleted' => true, 'team_id' => $teamId, 'soft' => true]);
}

$pdo->prepare('UPDATE teams SET deleted_at = :now WHERE id = :id')
    ->execute([':id' => $teamId, ':now' => $now]);

AuditLog::record([
    'action'         => 'admin.team_soft_delete',
    'actor_admin_id' => $actor['id'],
    'actor_role'     => $role,
    'before'         => ['id' => $teamId, 'name' => $team['name']],
    'after'          => ['deleted_at' => $now],
]);

ciq_json(['deleted' => true, 'team_id' => $teamId, 'soft' => true, 'deleted_at' => $now]);
