// Este site recebe atualizações do site de backoffice
        // Pode ser implementado com WebSockets, Server-Sent Events ou polling
        
        const timerDisplay = document.getElementById('timer');
        const partyName = document.getElementById('partyName');
        const statusText = document.getElementById('statusText');
        const statusIndicator = document.getElementById('statusIndicator');
        const progressBar = document.getElementById('progressBar');
        
        let totalSeconds = 0;
        let remainingSeconds = 0;
        let isRunning = false;
        let countdown;

        // Simulação de atualização (substituir por WebSocket ou API real)
        function updateTimer(party, minutes) {
            partyName.textContent = party.toUpperCase();
            totalSeconds = minutes * 60;
            remainingSeconds = totalSeconds;
            updateDisplay();
        }

        function startTimer() {
            if (isRunning) return;
            isRunning = true;
            statusText.textContent = 'Em curso';
            
            countdown = setInterval(() => {
                if (remainingSeconds > 0) {
                    remainingSeconds--;
                    updateDisplay();
                } else {
                    stopTimer();
                    statusText.textContent = 'Tempo esgotado';
                }
            }, 1000);
        }

        function stopTimer() {
            isRunning = false;
            clearInterval(countdown);
        }

        function resetTimer() {
            stopTimer();
            remainingSeconds = totalSeconds;
            statusText.textContent = 'Pronto';
            updateDisplay();
        }

        function updateDisplay() {
            const mins = Math.floor(remainingSeconds / 60);
            const secs = remainingSeconds % 60;
            timerDisplay.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
            
            // Update progress bar
            const progress = (remainingSeconds / totalSeconds) * 100;
            progressBar.style.width = `${progress}%`;
            
            // Update visual states based on remaining time
            timerDisplay.classList.remove('warning', 'danger');
            progressBar.classList.remove('warning', 'danger');
            
            const percentage = (remainingSeconds / totalSeconds) * 100;
            
            if (percentage <= 10 && percentage > 0) {
                timerDisplay.classList.add('danger');
                progressBar.classList.add('danger');
            } else if (percentage <= 25) {
                timerDisplay.classList.add('warning');
                progressBar.classList.add('warning');
            }
        }

        // API de comunicação com o backoffice
        // Este código pode ser expandido para usar WebSockets
        window.timerAPI = {
            setParty: updateTimer,
            start: startTimer,
            stop: stopTimer,
            reset: resetTimer,
            addTime: (seconds) => {
                remainingSeconds += seconds;
                totalSeconds += seconds;
                updateDisplay();
            }
        };

        // Exemplo de uso via console para testes:
        // timerAPI.setParty('PSD', 5);
        // timerAPI.start();

        // Simulação para demonstração
        setTimeout(() => {
            updateTimer('PSD', 5);
        }, 1000);