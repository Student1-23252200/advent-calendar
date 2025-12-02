document.addEventListener('DOMContentLoaded', () => {
    // State
    let state = {
        resolutions: [],
        days: {} // { "1": [resId1, resId2], "2": [] }
    };

    // DOM Elements
    const resolutionsListEl = document.getElementById('resolutions-list');
    const calendarGridEl = document.getElementById('calendar-grid');
    const statsContainerEl = document.getElementById('stats-container');
    const segmentedProgressBarEl = document.getElementById('overall-progress-bar');
    const newResInput = document.getElementById('new-resolution-input');
    const colorPaletteEl = document.getElementById('color-palette');
    const colorTriggerBtn = document.getElementById('color-trigger');
    const addResBtn = document.getElementById('add-resolution-btn');

    // Modal Elements
    const dayModal = document.getElementById('day-modal');
    const closeDayModalBtn = document.getElementById('close-day-modal');
    const modalDayTitle = document.getElementById('modal-day-title');
    const modalResList = document.getElementById('modal-resolutions-list');
    const closeDayModalDoneBtn = document.getElementById('close-day-modal-btn');

    // Add Resolution Modal Elements
    const addModal = document.getElementById('add-resolution-modal');
    const openAddModalBtn = document.getElementById('open-add-modal-btn');
    const closeAddModalBtn = document.getElementById('close-add-modal');

    // Delete Confirmation Modal Elements
    const deleteModal = document.getElementById('delete-confirm-modal');
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');

    let currentDayInModal = null;
    let selectedColor = '#c0392b'; // Default red
    let resolutionToDeleteId = null;

    const COLORS = [
        '#C0392B', // Christmas Red
        '#27AE60', // Holly Green
        '#F1C40F', // Star Gold
        '#BDC3C7', // Silver Bells
        '#2980B9', // Winter Night
        '#8E44AD', // Advent Purple
        '#D35400', // Cinnamon
        '#16A085', // Pine Green
        '#7F8C8D', // Slate (Winter Sky)
        '#E74C3C', // Candy Cane Red
        '#2ECC71', // Mistletoe Green
        '#E67E22', // Gingerbread
        '#9B59B6', // Sugar Plum
        '#34495E', // Silent Night
        '#1ABC9C', // Frosty Teal
        '#F39C12'  // Candlelight
    ];

    // Load Data
    loadState();
    initColorPalette();
    initProgressBar();
    updateColorTrigger();

    // Event Listeners
    addResBtn.addEventListener('click', addResolution);
    // Day Modal Listeners - Handled via inline onclick in HTML for robustness
    // closeDayModalBtn & closeDayModalDoneBtn listeners removed

    // Add Modal Listeners
    openAddModalBtn.addEventListener('click', () => {
        if (state.resolutions.length >= 16) {
            alert('Maximum of 16 resolutions reached!');
            return;
        }
        addModal.classList.remove('hidden');
        newResInput.focus();
    });
    closeAddModalBtn.addEventListener('click', () => addModal.classList.add('hidden'));

    colorTriggerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        colorPaletteEl.classList.toggle('hidden');
    });

    window.addEventListener('click', (e) => {
        if (e.target === dayModal) dayModal.classList.add('hidden');
        if (e.target === deleteModal) {
            deleteModal.classList.add('hidden');
            resolutionToDeleteId = null;
        }
        if (e.target === addModal) addModal.classList.add('hidden');

        // Close palette if clicking outside
        if (!colorPaletteEl.contains(e.target) && e.target !== colorTriggerBtn) {
            colorPaletteEl.classList.add('hidden');
        }
    });

    // Delete Modal Listeners
    if (cancelDeleteBtn) {
        cancelDeleteBtn.addEventListener('click', () => {
            console.log('Cancel delete clicked');
            deleteModal.classList.add('hidden');
            resolutionToDeleteId = null;
        });
    } else {
        console.error('cancelDeleteBtn element not found!');
    }

    if (confirmDeleteBtn) {
        confirmDeleteBtn.addEventListener('click', () => {
            console.log('Confirm delete clicked');
            if (resolutionToDeleteId) {
                console.log('Deleting resolution:', resolutionToDeleteId);
                deleteResolution(resolutionToDeleteId);
                deleteModal.classList.add('hidden');
                resolutionToDeleteId = null;
            } else {
                console.warn('No resolutionToDeleteId set');
            }
        });
    } else {
        console.error('confirmDeleteBtn element not found!');
    }

    // Old listeners removed

    // Functions
    function updateColorTrigger() {
        colorTriggerBtn.style.backgroundColor = selectedColor;
    }

    function initColorPalette() {
        colorPaletteEl.innerHTML = '';

        COLORS.forEach((color) => {
            const dot = document.createElement('div');
            dot.className = 'color-option';
            dot.style.backgroundColor = color;
            if (color === selectedColor) dot.classList.add('selected');

            dot.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent closing immediately
                document.querySelectorAll('.color-option').forEach(d => d.classList.remove('selected'));
                dot.classList.add('selected');
                selectedColor = color;
                updateColorTrigger();
                colorPaletteEl.classList.add('hidden');
            });

            colorPaletteEl.appendChild(dot);
        });
    }

    function initProgressBar() {
        segmentedProgressBarEl.innerHTML = '';
        for (let i = 0; i < 24; i++) {
            const segment = document.createElement('div');
            segment.className = 'progress-segment';
            segmentedProgressBarEl.appendChild(segment);
        }
    }

    function loadState() {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.get(['adventState'], (result) => {
                if (result.adventState) {
                    state = result.adventState;
                } else {
                    initEmptyState();
                }
                renderAll();
            });
        } else {
            // Polyfill for local testing
            const stored = localStorage.getItem('adventState');
            if (stored) {
                state = JSON.parse(stored);
            } else {
                initEmptyState();
            }
            renderAll();
        }
    }

    function initEmptyState() {
        for (let i = 1; i <= 24; i++) {
            if (!state.days[i]) state.days[i] = [];
        }
    }

    function saveState() {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ adventState: state }, () => {
                renderAll();
            });
        } else {
            // Polyfill for local testing
            localStorage.setItem('adventState', JSON.stringify(state));
            renderAll();
        }
    }

    function addResolution() {
        if (state.resolutions.length >= 16) {
            alert('Maximum of 16 resolutions reached!');
            return;
        }

        const text = newResInput.value.trim();

        if (!text) return;

        const newRes = {
            id: Date.now().toString(),
            text: text,
            color: selectedColor
        };

        state.resolutions.push(newRes);
        newResInput.value = '';
        addModal.classList.add('hidden'); // Close modal
        saveState();
    }

    function deleteResolution(id) {
        state.resolutions = state.resolutions.filter(r => r.id !== id);
        // Clean up days
        for (let day in state.days) {
            state.days[day] = state.days[day].filter(resId => resId !== id);
        }
        saveState();
    }

    function toggleResolutionForDay(day, resId) {
        if (!state.days[day]) state.days[day] = [];

        const index = state.days[day].indexOf(resId);
        if (index === -1) {
            state.days[day].push(resId);
        } else {
            state.days[day].splice(index, 1);
        }
        saveState();
        // No longer re-rendering the whole list here to prevent focus loss
        // The checkbox state is already updated by the user click
        // We just need to ensure the calendar view updates when the modal closes or immediately
        renderCalendar(); // Update dots in background
        renderStats(); // Update stats in background
    }

    // Rendering
    function renderAll() {
        renderResolutionsList();
        renderCalendar();
        renderStats();
    }

    function renderResolutionsList() {
        resolutionsListEl.innerHTML = '';
        state.resolutions.forEach(res => {
            const chip = document.createElement('div');
            chip.className = 'resolution-chip';
            chip.innerHTML = `
                <div class="resolution-color-dot" style="background-color: ${res.color}"></div>
                <span>${res.text}</span>
                <button class="delete-res-btn" data-id="${res.id}">&times;</button>
            `;

            chip.querySelector('.delete-res-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                resolutionToDeleteId = res.id;
                console.log('Delete requested for:', resolutionToDeleteId);
                deleteModal.classList.remove('hidden');
            });

            resolutionsListEl.appendChild(chip);
        });
    }

    function renderCalendar() {
        calendarGridEl.innerHTML = '';
        const today = new Date();
        const currentMonth = today.getMonth(); // 0-11, 11 is December
        const currentDate = today.getDate();

        for (let i = 1; i <= 24; i++) {
            const dayBox = document.createElement('div');
            dayBox.className = 'day-box';

            // Highlight current day
            if (currentMonth === 11 && currentDate === i) {
                dayBox.classList.add('current-day');
            }

            dayBox.innerHTML = `
                <div class="day-number">${i}</div>
                <div class="dots-container dots-top"></div>
                <div class="dots-container dots-right"></div>
                <div class="dots-container dots-bottom"></div>
                <div class="dots-container dots-left"></div>
            `;

            // Add indicators
            const top = dayBox.querySelector('.dots-top');
            const right = dayBox.querySelector('.dots-right');
            const bottom = dayBox.querySelector('.dots-bottom');
            const left = dayBox.querySelector('.dots-left');

            if (state.days[i]) {
                // We need to map completed resolutions to their index in the main list to know where to place them
                // Or just place them in order of appearance in the completed list? 
                // Better: Place them based on their resolution index to keep position consistent?
                // User said "make up to 16 dots... 4 on each side".
                // Let's iterate through ALL resolutions and check if they are completed for this day.

                state.resolutions.forEach((res, index) => {
                    if (state.days[i].includes(res.id)) {
                        const dot = document.createElement('div');
                        dot.className = 'indicator';
                        dot.style.backgroundColor = res.color;

                        if (index < 4) bottom.appendChild(dot);
                        else if (index < 8) top.appendChild(dot);
                        else if (index < 12) right.appendChild(dot);
                        else if (index < 16) left.appendChild(dot);
                    }
                });
            }

            dayBox.addEventListener('click', () => openDayModal(i));
            calendarGridEl.appendChild(dayBox);
        }
    }

    function renderStats() {
        statsContainerEl.innerHTML = '';
        let totalCompleted = 0;
        let totalPossible = state.resolutions.length * 24;

        state.resolutions.forEach(res => {
            let completedCount = 0;
            for (let i = 1; i <= 24; i++) {
                if (state.days[i] && state.days[i].includes(res.id)) {
                    completedCount++;
                }
            }
            totalCompleted += completedCount;

            const percent = Math.round((completedCount / 24) * 100);

            const statItem = document.createElement('div');
            statItem.className = 'stat-item';
            statItem.innerHTML = `
                <div class="stat-name" title="${res.text}">${res.text}</div>
                <div class="stat-bar-bg">
                    <div class="stat-bar-fill" style="width: ${percent}%; background-color: ${res.color};"></div>
                </div>
                <div class="stat-percent">${percent}%</div>
            `;
            statsContainerEl.appendChild(statItem);
        });

        // Update Segmented Progress Bar
        const totalPercent = totalPossible > 0 ? (totalCompleted / totalPossible) : 0;
        const filledSegments = Math.round(totalPercent * 24);

        const segments = segmentedProgressBarEl.querySelectorAll('.progress-segment');
        segments.forEach((seg, index) => {
            if (index < filledSegments) {
                seg.classList.add('filled');
            } else {
                seg.classList.remove('filled');
            }
        });
    }

    function openDayModal(day) {
        currentDayInModal = day;
        modalDayTitle.textContent = `Day ${day}`;
        renderModalItems(day);
        dayModal.classList.remove('hidden');
    }

    function renderModalItems(day) {
        modalResList.innerHTML = '';
        state.resolutions.forEach(res => {
            const isCompleted = state.days[day] && state.days[day].includes(res.id);

            const item = document.createElement('div');
            item.className = 'modal-res-item';
            item.innerHTML = `
                <input type="checkbox" class="modal-res-checkbox" ${isCompleted ? 'checked' : ''}>
                <div class="resolution-color-dot" style="background-color: ${res.color}"></div>
                <span>${res.text}</span>
            `;

            const checkbox = item.querySelector('input');

            // Toggle when clicking the item row (but not if clicking checkbox directly, handled by change)
            item.addEventListener('click', (e) => {
                if (e.target !== checkbox) {
                    checkbox.checked = !checkbox.checked;
                    toggleResolutionForDay(day, res.id);
                }
            });

            // Handle checkbox change directly
            checkbox.addEventListener('change', () => {
                toggleResolutionForDay(day, res.id);
            });

            modalResList.appendChild(item);
        });
    }
});
