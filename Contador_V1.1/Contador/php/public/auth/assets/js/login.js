document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('loginForm');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const showPassword = document.getElementById('showPassword');
    const message = document.getElementById('loginMessage');
    const button = document.getElementById('loginBtn');

    showPassword.addEventListener('change', () => {
        passwordInput.type = showPassword.checked ? 'text' : 'password';
    });

    const goToDashboard = (user) => {
        sessionStorage.setItem('backofficeUser', JSON.stringify(user));

        if ((user.role || '').toString() === 'mesa') {
            window.location.href = '../backend/index.html';
            return;
        }

        window.location.href = '../admin/index.html';
    };

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        message.innerHTML = '';

        const username = usernameInput.value.trim();
        const password = passwordInput.value.trim();

        if (!username || !password) {
            message.innerHTML = '<div class="alert alert-danger alert-inline">Preenche o utilizador e a palavra-passe.</div>';
            return;
        }

        button.disabled = true;
        button.textContent = 'A validar...';

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (!response.ok) {
                message.innerHTML = '<div class="alert alert-danger alert-inline">' + (data.error || 'Credenciais inválidas.') + '</div>';
                return;
            }

            message.innerHTML = '<div class="alert alert-success alert-inline">Login efetuado com sucesso.</div>';

            setTimeout(() => {
                goToDashboard(data);
            }, 600);
        } catch (error) {
            message.innerHTML = '<div class="alert alert-danger alert-inline">Erro ao comunicar com o servidor.</div>';
        } finally {
            button.disabled = false;
            button.textContent = 'Entrar';
        }
    });
});