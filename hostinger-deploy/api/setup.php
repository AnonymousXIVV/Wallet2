<?php
/**
 * ONE-TIME SETUP SCRIPT — Run this once after uploading to Hostinger.
 * Visit: https://yourdomain.com/api/setup.php
 * DELETE this file after setup is complete.
 */

// Simple token protection — change this before uploading
define('SETUP_TOKEN', 'chainiq-setup-2024');

if (($_GET['token'] ?? '') !== SETUP_TOKEN) {
    http_response_code(403);
    die('<h2>Access denied.</h2><p>Pass ?token=chainiq-setup-2024 to run setup.</p>');
}

require __DIR__ . '/src/Bootstrap.php';

echo '<pre>';
echo "=== Chain-IQ Setup ===\n\n";

// Run migrations
try {
    $result = CIQ\Migrate::run();
    echo "Migrations applied: ";
    echo empty($result['applied']) ? "(none — already up to date)\n" : implode(', ', $result['applied']) . "\n";
    echo "Schema version: " . $result['current'] . "\n";
} catch (Throwable $e) {
    echo "ERROR running migrations: " . $e->getMessage() . "\n";
}

// Check storage is writable
echo "\nStorage directory: " . CIQ_STORAGE . "\n";
echo "Writable: " . (is_writable(CIQ_STORAGE) ? "YES ✓" : "NO — chmod 755 api/storage/") . "\n";

// Check DB
echo "Database: " . CIQ_DB_PATH . "\n";
echo "DB exists: " . (file_exists(CIQ_DB_PATH) ? "YES ✓" : "NO (will be created on first request)") . "\n";

// PHP extensions
$required = ['pdo', 'pdo_sqlite', 'sqlite3', 'mbstring', 'json', 'openssl'];
echo "\nPHP extensions:\n";
foreach ($required as $ext) {
    echo "  $ext: " . (extension_loaded($ext) ? "OK ✓" : "MISSING ✗") . "\n";
}

echo "\n=== Setup complete! Delete this file now. ===\n";
echo '</pre>';
