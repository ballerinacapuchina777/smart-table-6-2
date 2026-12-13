import './fonts/ys-display/fonts.css';
import './style.css';

import { initData } from './data.js';
import { processFormData } from './lib/utils.js';

// Подключаем модули таблицы
import { initTable } from './components/table.js';
import { initSearching } from './components/searching.js';
import { initFiltering } from './components/filtering.js';
import { initSorting } from './components/sorting.js';
import { initPagination } from './components/pagination.js';

const api = initData();
let renderVersion = 0;
let initialized = false;

// Собираем состояние полей таблицы
function collectState() {
    const state = processFormData(new FormData(sampleTable.container));
    return {
        ...state,
        rowsPerPage: parseInt(state.rowsPerPage, 10) || 10,
        page: parseInt(state.page ?? '1', 10) || 1
    };
}

// Перерисовываем таблицу после получения данных с сервера
async function render(action) {
    if (!initialized) return;
    const version = ++renderVersion;
    const state = collectState();
    let query = {};

    query = applySearching(query, state, action);
    query = applyFiltering(query, state, action);
    query = applySorting(query, state, action);
    query = applyPagination(query, state, action);

    try {
        let { total, items } = await api.getRecords(query);
        if (version !== renderVersion) return;

        // Число записей на сервере могло измениться между запросами
        const lastPage = Math.max(1, Math.ceil(total / query.limit));
        if (query.page > lastPage) {
            query = { ...query, page: lastPage };
            ({ total, items } = await api.getRecords(query));
            if (version !== renderVersion) return;
        }

        updatePagination(total, query);
        sampleTable.render(items);
        status.textContent = '';
        status.hidden = true;
    } catch (error) {
        if (version === renderVersion) showError(error);
    }
}

// Создаём таблицу
const sampleTable = initTable({
    tableTemplate: 'table',
    rowTemplate: 'row',
    before: ['search', 'header', 'filter'],
    after: ['pagination']
}, render);

const applySearching = initSearching('search');
const { applyFiltering, updateIndexes } = initFiltering(sampleTable.filter.elements);
const applySorting = initSorting([
    sampleTable.header.elements.sortByDate,
    sampleTable.header.elements.sortByTotal
]);
const { applyPagination, updatePagination } = initPagination(
    sampleTable.pagination.elements,
    (element, page, isCurrent) => {
        const input = element.querySelector('input');
        const label = element.querySelector('span');
        input.value = page;
        input.checked = isCurrent;
        label.textContent = page;
        element.setAttribute('aria-label', `Goto page ${page}`);
        return element;
    }
);

const appRoot = document.querySelector('#app');
const status = document.createElement('p');
status.setAttribute('role', 'alert');
status.hidden = true;
appRoot.append(status, sampleTable.container);

function showError(error) {
    status.textContent = 'Не удалось загрузить данные. Попробуйте обновить страницу.';
    status.hidden = false;
    console.error(error);
}

async function init() {
    const indexes = await api.getIndexes();
    updateIndexes(sampleTable.filter.elements, {
        searchBySeller: indexes.sellers
    });
    initialized = true;
}

init().then(() => render()).catch(showError);
