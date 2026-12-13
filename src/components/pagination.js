import { getPages } from '../lib/utils.js';

export const initPagination = (
    { pages, fromRow, toRow, totalRows },
    createPage
) => {
    // Сохраняем шаблон кнопки страницы
    const pageTemplate = pages.firstElementChild.cloneNode(true);
    pages.replaceChildren();

    let pageCount;
    let lastCriteria;

    const applyPagination = (query, state, action) => {
        const limit = Math.max(1, state.rowsPerPage || 10);
        let page = state.page || 1;
        const criteria = new URLSearchParams({ ...query, limit }).toString();

        // При изменении условий запроса начинаем с первой страницы
        if (lastCriteria !== undefined && lastCriteria !== criteria) {
            page = 1;
        } else if (action) {
            switch (action.name) {
                case 'prev':
                    page -= 1;
                    break;
                case 'next':
                    page += 1;
                    break;
                case 'first':
                    page = 1;
                    break;
                case 'last':
                    page = pageCount ?? 1;
                    break;
            }
        }
        lastCriteria = criteria;
        page = Math.max(1, Math.min(page, Math.max(1, pageCount ?? page)));
        return Object.assign({}, query, { limit, page });
    };

    const updatePagination = (total, { page, limit }) => {
        pageCount = Math.ceil(total / limit);
        const visiblePages = getPages(page, pageCount, 5);

        pages.replaceChildren(
            ...visiblePages.map(pageNumber => {
                const element = pageTemplate.cloneNode(true);
                return createPage(element, pageNumber, pageNumber === page);
            })
        );

        const skip = (page - 1) * limit;
        fromRow.textContent = total ? skip + 1 : 0;
        toRow.textContent = Math.min(skip + limit, total);
        totalRows.textContent = total;
    };

    return { applyPagination, updatePagination };
};
