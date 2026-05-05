<?php
namespace Controllers;

use Database\Connection;

class PartidosController
{
    public function getAll()
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query('SELECT * FROM partidos ORDER BY id ASC');
        echo json_encode($stmt->fetchAll(\PDO::FETCH_ASSOC));
    }

    public function get($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query(
            'SELECT * FROM partidos WHERE id = :id LIMIT 1',
            ['id' => $id]
        );

        $item = $stmt->fetch(\PDO::FETCH_ASSOC);

        if (!$item) {
            http_response_code(404);
            echo json_encode(['error' => 'Partido não encontrado']);
            return;
        }

        echo json_encode($item);
    }

    public function create($payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        if (empty($payload['nome'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Nome obrigatório']);
            return;
        }

        $logo = $payload['logo'] ?? null;

        // Handle file upload
        if (isset($_FILES['imageFile']) && $_FILES['imageFile']['error'] === UPLOAD_ERR_OK) {
            $uploadDir = dirname(__DIR__, 2) . '/public/image/partidos/';
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0755, true);
            }
            $fileName = basename($_FILES['imageFile']['name']);
            $targetPath = $uploadDir . $fileName;
            if (move_uploaded_file($_FILES['imageFile']['tmp_name'], $targetPath)) {
                $logo = '/image/partidos/' . $fileName;
            } else {
                http_response_code(500);
                echo json_encode(['error' => 'Erro ao guardar imagem']);
                return;
            }
        }

        $stmt = Connection::query(
            'INSERT INTO partidos (nome, abreviacao, logo) VALUES (:nome, :abreviacao, :logo)',
            [
                'nome' => $payload['nome'],
                'abreviacao' => $payload['abreviacao'] ?? null,
                'logo' => $logo,
            ]
        );

        http_response_code(201);
        echo json_encode(['success' => true, 'id' => Connection::getInstance()->lastInsertId()]);
    }

    public function update($id, $payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        $logo = $payload['logo'] ?? null;

        // Handle file upload
        if (isset($_FILES['imageFile']) && $_FILES['imageFile']['error'] === UPLOAD_ERR_OK) {
            $uploadDir = dirname(__DIR__, 2) . '/public/image/partidos/';
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0755, true);
            }
            $fileName = basename($_FILES['imageFile']['name']);
            $targetPath = $uploadDir . $fileName;
            if (move_uploaded_file($_FILES['imageFile']['tmp_name'], $targetPath)) {
                $logo = '/image/partidos/' . $fileName;
            } else {
                http_response_code(500);
                echo json_encode(['error' => 'Erro ao guardar imagem']);
                return;
            }
        }

        $stmt = Connection::query(
            'UPDATE partidos
             SET nome = :nome, abreviacao = :abreviacao, logo = :logo
             WHERE id = :id',
            [
                'id' => $id,
                'nome' => $payload['nome'] ?? '',
                'abreviacao' => $payload['abreviacao'] ?? null,
                'logo' => $logo,
            ]
        );

        echo json_encode(['success' => true, 'updated' => $stmt->rowCount()]);
    }

    public function delete($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        // Remove automaticamente tempos associados antes de apagar o partido.
        Connection::query('DELETE FROM tempos WHERE id_partido = :id', ['id' => $id]);

        $stmt = Connection::query('DELETE FROM partidos WHERE id = :id', ['id' => $id]);
        echo json_encode(['success' => true, 'deleted' => $stmt->rowCount()]);
    }
}