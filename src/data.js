const BASE_URL = 'https://webinars.webdev.education-services.ru/sp7-api';

async function fetchJSON(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Ошибка запроса: HTTP ${response.status}`);
    }
    return response.json();
}

export function initData() {
    let sellers;
    let customers;
    let indexesRequest;
    let lastQuery;
    let lastResult;

    const mapRecords = data => data.map(item => ({
        id: item.receipt_id,
        date: item.date,
        seller: sellers[item.seller_id],
        customer: customers[item.customer_id],
        total: item.total_amount
    }));

    const getIndexes = async () => {
        if (!sellers || !customers) {
            if (!indexesRequest) {
                indexesRequest = Promise.all([
                    fetchJSON(`${BASE_URL}/sellers`),
                    fetchJSON(`${BASE_URL}/customers`)
                ]);
            }
            try {
                [sellers, customers] = await indexesRequest;
            } finally {
                indexesRequest = undefined;
            }
        }
        return { sellers, customers };
    };

    const getRecords = async (query = {}, isUpdated = false) => {
        const nextQuery = new URLSearchParams(query).toString();
        if (lastResult && lastQuery === nextQuery && !isUpdated) {
            return lastResult;
        }

        await getIndexes();
        const records = await fetchJSON(`${BASE_URL}/records?${nextQuery}`);
        const result = {
            total: records.total,
            items: mapRecords(records.items)
        };
        lastQuery = nextQuery;
        lastResult = result;
        return result;
    };

    return { getIndexes, getRecords };
}
