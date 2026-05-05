<?php
namespace Controllers;

use Database\Connection;

class TemasController
{
    public function getAll()
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query('SELECT * FROM temas ORDER BY id ASC');
        echo json_encode($stmt->fetchAll(\PDO::FETCH_ASSOC));
    }

    public function get($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query(
            'SELECT * FROM temas WHERE id = :id LIMIT 1',
            ['id' => $id]
        );

        $item = $stmt->fetch(\PDO::FETCH_ASSOC);

        if (!$item) {
            http_response_code(404);
            echo json_encode(['error' => 'Tema não encontrado']);
            return;
        }

        echo json_encode($item);
    }

    public function create($payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        if (empty($payload['titulo'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Título obrigatório']);
            return;
        }

        $stmt = Connection::query(
            'INSERT INTO temas (titulo) VALUES (:titulo)',
            [
                'titulo' => $payload['titulo'],
            ]
        );

        http_response_code(201);
        echo json_encode(['success' => true, 'id' => Connection::getInstance()->lastInsertId()]);
    }

    public function update($id, $payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query(
            'UPDATE temas
             SET titulo = :titulo
             WHERE id = :id',
            [
                'id' => $id,
                'titulo' => $payload['titulo'] ?? '',
            ]
        );

        echo json_encode(['success' => true, 'updated' => $stmt->rowCount()]);
    }

    public function delete($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        $db = Connection::getInstance();
        $db->beginTransaction();

        try {
            $deletedTemps = Connection::query('DELETE FROM tempos WHERE id_tema = :id', ['id' => $id])->rowCount();
            $deletedTheme = Connection::query('DELETE FROM temas WHERE id = :id', ['id' => $id])->rowCount();

            $db->commit();

            echo json_encode([
                'success' => true,
                'deleted_theme' => $deletedTheme,
                'deleted_tempos' => $deletedTemps,
            ]);
        } catch (\Throwable $e) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }

            http_response_code(500);
            echo json_encode(['error' => 'Não foi possível eliminar o tema', 'message' => $e->getMessage()]);
        }
    }
}