document.addEventListener("DOMContentLoaded", () => {
    const chatBox = document.getElementById("chat-box");
    const userInput = document.getElementById("user-input");
    const sendBtn = document.getElementById("send-btn");
    const voiceBtn = document.getElementById("voice-btn");
    const typingIndicator = document.getElementById("typing-indicator");
    const historyList = document.getElementById("history-list");
    const suggestionChips = document.getElementById("suggestion-chips");
    
    // Mobile Sidebar Elements
    const sidebar = document.getElementById("sidebar");
    const mobileMenuBtn = document.getElementById("mobile-menu-btn");
    const closeSidebarBtn = document.getElementById("close-sidebar-btn");
    const mobileOverlay = document.getElementById("mobile-overlay");

    // Force elements to hide on load to prevent the dark screen overlay bug
    typingIndicator.style.display = "none";
    mobileOverlay.style.display = "none";

    // Get current time formatted
    function getCurrentTime() {
        const now = new Date();
        return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function toggleSidebar(show) {
        if(show) {
            sidebar.classList.add("open");
            mobileOverlay.style.display = "block"; 
        } else {
            sidebar.classList.remove("open");
            mobileOverlay.style.display = "none"; 
        }
    }
    mobileMenuBtn.addEventListener("click", () => toggleSidebar(true));
    closeSidebarBtn.addEventListener("click", () => toggleSidebar(false));
    mobileOverlay.addEventListener("click", () => toggleSidebar(false));

    // Handle Quick Suggestion Chips
    document.querySelectorAll('.chip').forEach(chip => {
        chip.addEventListener('click', (e) => {
            userInput.value = e.target.innerText;
            userInput.focus();
            userInput.dispatchEvent(new Event('input')); // Triggers perfect auto-resize
        });
    });

    async function fetchHistoryAndRecover() {
        try {
            const response = await fetch("/api/history");
            const data = await response.json();
            
            historyList.innerHTML = "";
            data.history.forEach(session => {
                const li = document.createElement("li");
                li.innerHTML = `<i class="fas fa-file-medical-alt"></i> ${session.title}`;
                li.dataset.id = session.id;
                li.addEventListener("click", () => {
                    loadChatSession(session.id);
                    toggleSidebar(false); 
                });
                historyList.appendChild(li);
            });

            if (data.current_session && data.history.find(s => s.id === data.current_session)) {
                loadChatSession(data.current_session, true);
            } else {
                showWelcomeMessage();
            }
        } catch (error) {
            console.error("Failed to load history list");
            showWelcomeMessage();
        }
    }

    // Enhanced Welcome Dashboard with Interactive Buttons
    function showWelcomeMessage() {
        chatBox.innerHTML = `
            <div class="welcome-card">
                <i class="fas fa-heartbeat" style="font-size: 3.5rem; color: var(--primary-color); margin-bottom: 20px; filter: drop-shadow(0 4px 6px rgba(15,118,110,0.2));"></i>
                <h3>Welcome to Health AI</h3>
                <p>Describe your symptoms below for an AI-powered preliminary assessment. Our system analyzes your symptoms against clinical databases to provide insights.</p>
                
                <div class="features-grid">
                    <div class="feature-item" id="btn-symptom-analysis" title="Click to start a symptom analysis">
                        <i class="fas fa-search-plus"></i>
                        <strong>Symptom Analysis</strong>
                        <div style="font-size: 0.85rem; color: var(--text-secondary); margin-top: 5px;">AI evaluation of complex symptoms.</div>
                    </div>
                    <div class="feature-item" id="btn-specialist-routing" title="Click to find a specialist">
                        <i class="fas fa-user-md"></i>
                        <strong>Specialist Routing</strong>
                        <div style="font-size: 0.85rem; color: var(--text-secondary); margin-top: 5px;">Know exactly which doctor to visit.</div>
                    </div>
                </div>
                <div style="background: rgba(220, 38, 38, 0.08); padding: 12px; border-radius: 10px; color: var(--danger-color); font-size: 0.85rem; display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 10px; border: 1px solid rgba(220, 38, 38, 0.2);">
                    <i class="fas fa-exclamation-circle"></i> <strong>Not for emergency use.</strong>
                </div>
            </div>`;
            suggestionChips.style.display = "flex"; // Show chips

            // Interactive Buttons logic
            document.getElementById('btn-symptom-analysis').addEventListener('click', () => {
                userInput.value = "Symptom Analysis Request.\nMy symptoms are: ";
                userInput.focus();
                userInput.dispatchEvent(new Event('input')); 
            });

            document.getElementById('btn-specialist-routing').addEventListener('click', () => {
                userInput.value = "Specialist Routing Request.\nMy symptoms are: ";
                userInput.focus();
                userInput.dispatchEvent(new Event('input'));
            });
    }

    async function loadChatSession(sessionId, isRecovery = false) {
        try {
            const response = await fetch(`/api/history/${sessionId}`);
            const data = await response.json();
            
            if (data.status === "success") {
                chatBox.innerHTML = ""; 
                suggestionChips.style.display = "none"; // Hide chips on old chats
                
                if(!isRecovery) {
                    appendMessage("bot", "Past clinical session loaded. You can continue adding symptoms to this assessment.", getCurrentTime());
                }
                
                data.messages.forEach(msg => {
                    const time = msg.timestamp || "";
                    appendMessage("user", msg.user, time);
                    try {
                        const botData = JSON.parse(msg.bot);
                        botData.timestamp = time; // inject time
                        renderBotResponse(botData);
                    } catch (e) {
                        appendMessage("bot", msg.bot, time); 
                    }
                });

                document.querySelectorAll(".history-list li").forEach(li => li.classList.remove("active"));
                const activeLi = document.querySelector(`.history-list li[data-id="${sessionId}"]`);
                if(activeLi) activeLi.classList.add("active");
            }
        } catch (error) {
            console.error("Failed to load past session");
        }
    }

    fetchHistoryAndRecover();

    function setInputLock(isLocked) {
        userInput.disabled = isLocked;
        sendBtn.disabled = isLocked;
        voiceBtn.disabled = isLocked;
        if (isLocked) {
            typingIndicator.style.display = "flex"; 
            chatBox.scrollTop = chatBox.scrollHeight;
        } else {
            typingIndicator.style.display = "none"; 
            userInput.focus();
        }
    }

    const sendMessage = async () => {
        const message = userInput.value.trim();
        if (!message) return;

        // Hide welcome card & chips if they exist
        const welcomeCard = document.querySelector('.welcome-card');
        if(welcomeCard) chatBox.innerHTML = "";
        suggestionChips.style.display = "none";

        const currentTime = getCurrentTime();
        appendMessage("user", message, currentTime);
        
        userInput.value = "";
        userInput.style.height = "auto";
        setInputLock(true);

        try {
            const response = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message })
            });

            const data = await response.json();
            setInputLock(false);

            if (data.error) {
                appendMessage("bot", `<span style="color:var(--danger-color)"><i class="fas fa-exclamation-triangle"></i> <strong>System Notice:</strong> ${data.error}</span>`, getCurrentTime(), true);
                return;
            }

            data.timestamp = data.timestamp || getCurrentTime();
            renderBotResponse(data);
            speak(data.conversational_response); 
            fetchHistoryAndRecover(); 

        } catch (error) {
            setInputLock(false); 
            appendMessage("bot", `<span style="color:var(--danger-color)"><i class="fas fa-wifi"></i> Network connection lost. Please check your internet and try again.</span>`, getCurrentTime(), true);
        }
    };

    sendBtn.addEventListener("click", sendMessage);
    userInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // Auto-resize logic
    userInput.addEventListener("input", function() {
        this.style.height = "auto";
        this.style.height = (this.scrollHeight) + "px";
    });

    function renderBotResponse(data) {
        let htmlContent = "";

        if (data.risk_level === "Emergency" && data.emergency_warning) {
            htmlContent += `<div class="risk-badge risk-emergency"><i class="fas fa-ambulance"></i> EMERGENCY: ${data.emergency_warning}</div>`;
        } else {
            let badgeClass = "risk-low"; let icon = "fa-check-circle";
            if (data.risk_level === "Moderate Risk") { badgeClass = "risk-moderate"; icon = "fa-exclamation-circle"; }
            if (data.risk_level === "High Risk") { badgeClass = "risk-high"; icon = "fa-exclamation-triangle"; }
            htmlContent += `<div class="risk-badge ${badgeClass}"><i class="fas ${icon}"></i> Assessment: ${data.risk_level}</div>`;
        }

        htmlContent += `<p>${data.conversational_response}</p>`;

        if (data.conditions && data.conditions.length > 0) {
            htmlContent += `<div style="overflow-x:auto;">
                <table class="disease-table">
                    <thead><tr><th>Possible Condition</th><th>Confidence</th><th>Symptoms Matched</th><th>Clinical Recommendation</th></tr></thead>
                    <tbody>`;
            data.conditions.forEach(cond => {
                htmlContent += `<tr><td><strong>${cond.name}</strong></td><td><span style="background:var(--bg-color); padding:4px 8px; border-radius:4px; font-weight:bold;">${cond.confidence}</span></td><td>${cond.symptoms_matched}</td><td>${cond.recommendation}</td></tr>`;
            });
            htmlContent += `</tbody></table></div>`;
        }

        if (data.suggested_specialist) {
            htmlContent += `<div class="specialist-rec"><i class="fas fa-user-md"></i> Suggested Specialist: <strong>${data.suggested_specialist}</strong></div>`;
        }

        appendMessage("bot", htmlContent, data.timestamp, true);
    }

    function appendMessage(sender, text, time = "", isHTML = false) {
        const msgDiv = document.createElement("div");
        msgDiv.className = `message ${sender}`;
        
        const avatar = document.createElement("div");
        avatar.className = `avatar ${sender}-avatar`;
        avatar.innerHTML = sender === "bot" ? '<i class="fas fa-robot"></i>' : '<i class="fas fa-user"></i>';

        const contentWrapper = document.createElement("div");
        contentWrapper.className = "message-content-wrapper";

        const content = document.createElement("div");
        content.className = "message-content";
        
        // Preserve line breaks for user messages!
        if (isHTML) {
            content.innerHTML = text;
        } else {
            content.textContent = text;
            content.style.whiteSpace = "pre-wrap"; 
        }

        contentWrapper.appendChild(content);

        // Add Timestamp
        if (time) {
            const timeSpan = document.createElement("span");
            timeSpan.className = "timestamp";
            timeSpan.textContent = time;
            contentWrapper.appendChild(timeSpan);
        }

        msgDiv.appendChild(avatar);
        msgDiv.appendChild(contentWrapper);
        chatBox.appendChild(msgDiv);
        chatBox.scrollTop = chatBox.scrollHeight;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition;
    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.onresult = (e) => {
            userInput.value = e.results[0][0].transcript;
            voiceBtn.style.color = "var(--text-secondary)";
            userInput.focus();
            userInput.dispatchEvent(new Event('input'));
        };
        recognition.onerror = () => voiceBtn.style.color = "var(--text-secondary)";
    } else {
        voiceBtn.style.display = "none";
    }

    voiceBtn.addEventListener("click", () => {
        if (recognition) { voiceBtn.style.color = "var(--danger-color)"; recognition.start(); }
    });

    function speak(text) {
        const synth = window.speechSynthesis;
        synth.speak(new SpeechSynthesisUtterance(text));
    }

    document.getElementById("theme-toggle-btn").addEventListener("click", () => {
        const currentTheme = document.documentElement.getAttribute("data-theme");
        document.documentElement.setAttribute("data-theme", currentTheme === "light" ? "dark" : "light");
        toggleSidebar(false);
    });

    document.getElementById("new-chat-btn").addEventListener("click", async () => {
        await fetch("/api/clear", { method: "POST" });
        showWelcomeMessage();
        fetchHistoryAndRecover(); 
        toggleSidebar(false);
    });

    document.getElementById("export-pdf-btn").addEventListener("click", () => {
        const oldDisplay = suggestionChips.style.display;
        suggestionChips.style.display = 'none';
        html2pdf().set({ margin: 10, filename: 'Clinical_Symptom_Report.pdf' }).from(chatBox).save().then(() => {
            suggestionChips.style.display = oldDisplay;
        });
        toggleSidebar(false);
    });
});