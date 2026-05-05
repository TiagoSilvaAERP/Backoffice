<?php
namespace Controllers;

class SettingsController
{
    private const DEFAULT_SETTINGS = [
        'colors' => [
            'normal' => '#2196f3',
            'warning' => '#ff9800',
            'danger' => '#ff3b3b',
        ],
        'alerts' => [
            'warningMinutes' => 5,
            'dangerMinutes' => 2,
        ],
        'appearance' => [
            'themeMode' => 'dark',
        ],
    ];

    private function getSettingsPath(): string
    {
        return __DIR__ . '/../../public/admin/assets/db/settings.json';
    }

    private function ensureSettingsFile(): void
    {
        $path = $this->getSettingsPath();
        $dir = dirname($path);

        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }

        if (!file_exists($path) || trim((string) file_get_contents($path)) === '') {
            file_put_contents($path, json_encode(self::DEFAULT_SETTINGS, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        }
    }

    private function respondJson(array $payload, int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    }

    private function readSettings(): array
    {
        $this->ensureSettingsFile();
        $content = file_get_contents($this->getSettingsPath());
        $json = json_decode((string) $content, true);

        if (!is_array($json)) {
            return self::DEFAULT_SETTINGS;
        }

        return array_replace_recursive(self::DEFAULT_SETTINGS, $json);
    }

    private function writeSettings(array $settings): bool
    {
        $path = $this->getSettingsPath();
        $encoded = json_encode($settings, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        if ($encoded === false) {
            return false;
        }

        return file_put_contents($path, $encoded . PHP_EOL) !== false;
    }

    public function getAll()
    {
        $settings = $this->readSettings();
        $this->respondJson($settings);
    }

    public function create($payload)
    {
        if (!is_array($payload)) {
            $this->respondJson(['error' => 'Payload inválido'], 400);
            return;
        }

        if (isset($payload['appearance']) && is_array($payload['appearance'])) {
            $payload['appearance']['themeMode'] = (($payload['appearance']['themeMode'] ?? 'dark') === 'light')
                ? 'light'
                : 'dark';
        }

        $current = $this->readSettings();
        $merged = array_replace_recursive($current, $payload);

        if (!$this->writeSettings($merged)) {
            $this->respondJson(['error' => 'Não foi possível guardar as definições'], 500);
            return;
        }

        $this->respondJson($merged, 200);
    }

    public function update($id, $payload)
    {
        $this->create($payload);
    }
}