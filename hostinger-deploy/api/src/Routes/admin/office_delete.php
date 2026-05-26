<?php
declare(strict_types=1);

/**
 * DELETE /api/admin/offices/{id}
 *
 * Default: soft-delete (sets deleted_at) when office has no staff/teams.
 * ?permanent=1: hard-delete only if already soft-deleted and still empty.
 *
 * Authorization: Super Admin only.
 */

use CIQ\AuditLog;
use CIQ\Db;
use CIQ\Middleware\AuthGuard;

$actor = AuthGuard::requireAdmin();
if ($actor['role'] !== 'Super Admin') {
    ciq_error('forbidden', 'only Super Admin may delete offices', 403);
}

$officeId = trim((string)($_GET['office_id'] ?? ''));
if ($officeId === '') {
    ciq_error('bad_request', 'office id is required', 400);
}

$permanent = (string)($_GET['permanent'] ?? '') === '1';

$pdo = Db::pdo();

$stmt = $pdo->prepare('SELECT id, name, deleted_at FROM offices WHERE id = :id LIMIT 1');
$stmt->execute([':id' => $officeId]);
$office = $stmt->fetch();
if (!$office) {
    ciq_error('not_found', 'office not found', 404);
}

$staffCountStmt = $pdo->prepare('SELECT COUNT(*) FROM admins WHERE office_id = :oid');
$staffCountStmt->execute([':oid' => $officeId]);
$staffCount = (int)$staffCountStmt->fetchColumn();

$teamCountStmt = $pdo->prepare(
    'SELECT COUNT(*) FROM teams WHERE office_id = :oid AND deleted_at IS NULL'
);
$teamCountStmt->execute([':oid' => $officeId]);
$teamCount = (int)$teamCountStmt->fetchColumn();

if ($staffCount > 0 || $teamCount > 0) {
    ciq_error(
        'conflict',
        sprintf(
            'office still has %d team(s) and %d staff member(s); reassign or delete them first',
            $teamCount,
            $staffCount
        ),
        409
    );
}

$now = gmdate('Y-m-d\TH:i:s\Z');

if ($permanent) {
    if ($office['deleted_at'] === null) {
        ciq_error('conflict', 'office must be soft-deleted before permanent removal', 409);
    }
    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM offices WHERE id = :id')->execute([':id' => $officeId]);
        AuditLog::record([
            'action'         => 'admin.office_delete',
            'actor_admin_id' => $actor['id'],
            'actor_role'     => $actor['role'],
            'before'         => ['id' => $officeId, 'name' => $office['name'], 'permanent' => true],
        ]);
        $pdo->commit();
    } catch (\Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    ciq_json(['deleted' => true, 'office_id' => $officeId, 'permanent' => true]);
}

if ($office['deleted_at'] !== null) {
    ciq_json(['deleted' => true, 'office_id' => $officeId, 'soft' => true]);
}

$pdo->prepare('UPDATE offices SET deleted_at = :now WHERE id = :id')
    ->execute([':id' => $officeId, ':now' => $now]);

AuditLog::record([
    'action'         => 'admin.office_soft_delete',
    'actor_admin_id' => $actor['id'],
    'actor_role'     => $actor['role'],
    'before'         => ['id' => $officeId, 'name' => $office['name']],
    'after'          => ['deleted_at' => $now],
]);

ciq_json(['deleted' => true, 'office_id' => $officeId, 'soft' => true, 'deleted_at' => $now]);
