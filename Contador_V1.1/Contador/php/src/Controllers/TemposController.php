<?php
namespace Controllers;

use Database\Connection;

class TemposController
{
    public function getAll()
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query('SELECT * FROM tempos ORDER BY id ASC');
        echo json_encode($stmt->fetchAll(\PDO::FETCH_ASSOC));
    }

    public function get($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query(
            'SELECT * FROM tempos WHERE id = :id LIMIT 1',
            ['id' => $id]
        );

        $item = $stmt->fetch(\PDO::FETCH_ASSOC);

        if (!$item) {
            http_response_code(404);
            echo json_encode(['error' => 'Tempo não encontrado']);
            return;
        }

        echo json_encode($item);
    }

    public function create($payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        if (empty($payload['id_partido']) || empty($payload['id_tema']) || !isset($payload['tempo'])) {
            http_response_code(400);
            echo json_encode(['error' => 'id_partido, id_tema e tempo são obrigatórios']);
            return;
        }

        $stmt = Connection::query(
            'INSERT INTO tempos (id_partido, id_tema, tempo) VALUES (:id_partido, :id_tema, :tempo)',
            [
                'id_partido' => $payload['id_partido'],
                'id_tema' => $payload['id_tema'],
                'tempo' => $payload['tempo'],
            ]
        );

        http_response_code(201);
        echo json_encode(['success' => true, 'id' => Connection::getInstance()->lastInsertId()]);
    }

    public function update($id, $payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query(
            'UPDATE tempos
             SET id_partido = :id_partido, id_tema = :id_tema, tempo = :tempo
             WHERE id = :id',
            [
                'id' => $id,
                'id_partido' => $payload['id_partido'] ?? null,
                'id_tema' => $payload['id_tema'] ?? null,
                'tempo' => $payload['tempo'] ?? 0,
            ]
        );

        echo json_encode(['success' => true, 'updated' => $stmt->rowCount()]);
    }

    public function delete($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query('DELETE FROM tempos WHERE id = :id', ['id' => $id]);
        echo json_encode(['success' => true, 'deleted' => $stmt->rowCount()]);
    }
}