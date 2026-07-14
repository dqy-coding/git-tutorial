(function() {
    // ========== DOM Elements ==========
    const taskInput   = document.getElementById('taskInput');
    const addBtn      = document.getElementById('addBtn');
    const taskList    = document.getElementById('taskList');
    const counter     = document.getElementById('counter');
    const clearBtn    = document.getElementById('clearCompleted');
    const filterBtns  = document.querySelectorAll('.filter-btn');

    // ========== State ==========
    const STORAGE_KEY = 'todo-app-tasks';
    let tasks = loadTasks();
    let currentFilter = 'all';
    let editingId = null;

    // ========== Persistence ==========
    function loadTasks() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    function saveTasks() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    }

    // ========== Helpers ==========
    function formatTime(ts) {
        const d = new Date(ts);
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function getFilteredTasks() {
        switch (currentFilter) {
            case 'active':    return tasks.filter(t => !t.completed);
            case 'completed': return tasks.filter(t => t.completed);
            default:          return [...tasks];
        }
    }

    // ========== Render ==========
    function render() {
        const filtered = getFilteredTasks();

        // Empty state
        if (filtered.length === 0) {
            const icons = { all: '📋', active: '🎉', completed: '📭' };
            const msgs = {
                all:       '还没有任务，快来添加第一个吧！',
                active:    '太棒了，所有任务都已完成！',
                completed: '还没有已完成的任务',
            };
            taskList.innerHTML = `
                <li class="empty-state">
                    <div class="icon">${icons[currentFilter]}</div>
                    <p>${msgs[currentFilter]}</p>
                </li>`;
        } else {
            taskList.innerHTML = filtered.map(t => `
                <li class="task-item${t.completed ? ' completed' : ''}" data-id="${t.id}">
                    <input type="checkbox" class="checkbox"
                        ${t.completed ? 'checked' : ''}
                        data-action="toggle"
                        title="标记完成/未完成" />
                    <span class="task-text" data-action="edit" title="双击编辑">${escapeHtml(t.text)}</span>
                    <span class="task-time">${formatTime(t.createdAt)}</span>
                    <button class="btn-icon btn-edit" data-action="edit" title="编辑">✎</button>
                    <button class="btn-icon btn-delete" data-action="delete" title="删除">✕</button>
                </li>
            `).join('');
        }

        // Update counter
        const activeCount = tasks.filter(t => !t.completed).length;
        counter.textContent = `${activeCount} 项任务`;
        clearBtn.style.display = tasks.some(t => t.completed) ? '' : 'none';
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ========== Actions ==========
    function addTask(text) {
        const trimmed = text.trim();
        if (!trimmed) return;
        if (trimmed.length > 200) {
            shake(taskInput);
            return;
        }
        tasks.unshift({
            id: Date.now(),
            text: trimmed,
            completed: false,
            createdAt: Date.now(),
        });
        saveTasks();
        taskInput.value = '';
        taskInput.focus();
        render();
    }

    function toggleTask(id) {
        const task = tasks.find(t => t.id === id);
        if (task) {
            task.completed = !task.completed;
            saveTasks();
            render();
        }
    }

    function deleteTask(id) {
        const li = taskList.querySelector(`[data-id="${id}"]`);
        if (li) {
            li.classList.add('removing');
            li.addEventListener('animationend', () => {
                tasks = tasks.filter(t => t.id !== id);
                saveTasks();
                render();
            }, { once: true });
        } else {
            tasks = tasks.filter(t => t.id !== id);
            saveTasks();
            render();
        }
    }

    function editTask(id, newText) {
        const trimmed = newText.trim();
        const task = tasks.find(t => t.id === id);
        if (task && trimmed && trimmed !== task.text) {
            task.text = trimmed;
            saveTasks();
        }
        editingId = null;
        render();
    }

    function clearCompleted() {
        const count = tasks.filter(t => t.completed).length;
        if (count === 0) return;
        if (confirm(`确定要清除 ${count} 项已完成的任务吗？`)) {
            tasks = tasks.filter(t => !t.completed);
            saveTasks();
            render();
        }
    }

    function shake(el) {
        el.style.animation = 'none';
        el.offsetHeight; // reflow
        el.style.animation = 'shake 0.4s ease';
        el.addEventListener('animationend', () => { el.style.animation = ''; }, { once: true });
    }

    // ========== Event Delegation ==========
    taskList.addEventListener('click', e => {
        const li = e.target.closest('.task-item');
        if (!li) return;
        const id = Number(li.dataset.id);
        const action = e.target.dataset.action;

        if (action === 'toggle') {
            toggleTask(id);
        } else if (action === 'delete') {
            deleteTask(id);
        } else if (action === 'edit' && e.target.classList.contains('task-text')) {
            // Click on text starts edit mode if not already editing
            if (editingId !== id) startEdit(id, e.target);
        }
    });

    // Double-click to edit
    taskList.addEventListener('dblclick', e => {
        const span = e.target.closest('.task-text');
        if (!span) return;
        const li = span.closest('.task-item');
        if (!li) return;
        startEdit(Number(li.dataset.id), span);
    });

    function startEdit(id, span) {
        if (editingId === id) return;
        // Commit any pending edit
        if (editingId !== null) commitEdit();
        editingId = id;
        span.contentEditable = 'true';
        span.focus();
        // Select all text
        const range = document.createRange();
        range.selectNodeContents(span);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
    }

    function commitEdit() {
        const span = taskList.querySelector('.task-text[contenteditable="true"]');
        if (!span) { editingId = null; return; }
        const li = span.closest('.task-item');
        const id = Number(li.dataset.id);
        editTask(id, span.textContent);
    }

    // Finish editing on Enter or blur
    document.addEventListener('keydown', e => {
        if (e.key === 'Enter' && editingId !== null) {
            e.preventDefault();
            commitEdit();
        }
        if (e.key === 'Escape' && editingId !== null) {
            editingId = null;
            render();
        }
    });

    document.addEventListener('click', e => {
        if (editingId !== null) {
            const editingSpan = taskList.querySelector('.task-text[contenteditable="true"]');
            if (editingSpan && !editingSpan.contains(e.target)) {
                commitEdit();
            }
        }
    });

    // Add task
    addBtn.addEventListener('click', () => addTask(taskInput.value));
    taskInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') addTask(taskInput.value);
    });

    // Clear completed
    clearBtn.addEventListener('click', clearCompleted);

    // Filters
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            render();
        });
    });

    // ========== Initial Render ==========
    render();
    taskInput.focus();
})();
