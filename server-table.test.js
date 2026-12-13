import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initData } from './src/data.js';
import { initSearching } from './src/components/searching.js';
import { initFiltering } from './src/components/filtering.js';
import { initSorting } from './src/components/sorting.js';
import { initPagination } from './src/components/pagination.js';

const record = { receipt_id: 7, date: '2026-01-01', seller_id: 1, customer_id: 2, total_amount: 150 };

test('API: parallel index loading, URL encoding, mapping, cache, forced refresh', async () => {
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async url => {
        calls.push(url);
        const path = new URL(url).pathname;
        return { ok: true, json: async () => path.endsWith('/sellers') ? {1: 'Seller'} : path.endsWith('/customers') ? {2: 'Customer'} : {total: 15, items: [record]} };
    };
    try {
        const api = initData();
        await Promise.all([api.getIndexes(), api.getIndexes()]);
        assert.equal(calls.length, 2);
        const query = { search: 'Иван & Анна', 'filter[seller]': 'Seller', limit: 10, page: 1, sort: 'total:up' };
        const result = await api.getRecords(query);
        assert.deepEqual(result, { total: 15, items: [{ id: 7, date: '2026-01-01', seller: 'Seller', customer: 'Customer', total: 150 }] });
        assert.deepEqual(Object.fromEntries(new URL(calls[2]).searchParams), {...query, limit: '10', page: '1'});
        assert.equal(await api.getRecords(query), result);
        assert.equal(calls.length, 3);
        await api.getRecords(query, true);
        assert.equal(calls.length, 4);
        await api.getRecords({...query, page: 2});
        assert.equal(calls.length, 5);
    } finally { globalThis.fetch = original; }
});

test('API: failed request is not cached', async () => {
    const original = globalThis.fetch;
    let recordsCalls = 0;
    globalThis.fetch = async url => url.includes('/records?')
        ? (++recordsCalls === 1 ? {ok: false, status: 503} : {ok: true, json: async () => ({total: 0, items: []})})
        : {ok: true, json: async () => ({})};
    try {
        const api = initData();
        await assert.rejects(api.getRecords({page: 1}), /503/);
        assert.deepEqual(await api.getRecords({page: 1}), {total: 0, items: []});
        assert.equal(recordsCalls, 2);
    } finally {globalThis.fetch = original;}
});

test('Search: query is immutable, empty field omitted', () => {
    const search = initSearching('search');
    const base = {limit: 10};
    assert.deepEqual(search(base, {search: 'John'}), {limit: 10, search: 'John'});
    assert.deepEqual(base, {limit: 10});
    assert.equal(search(base, {search: ''}), base);
});

test('Filters: seller indexes, date, customer, amount bounds and clear button', () => {
    const field = (tagName, name, value) => ({tagName, name, value});
    const seller = {...field('SELECT','seller','Alice'), options: [], append(...options) { this.options.push(...options); }};
    const date = field('INPUT','date','2026');
    const customer = field('INPUT','customer','John');
    const elements = {searchBySeller:seller, date, customer, from:field('INPUT','totalFrom','0'), to:field('INPUT','totalTo','500'), button:field('BUTTON','clear','ignored')};
    const {applyFiltering,updateIndexes} = initFiltering(elements);
    const doc = globalThis.document;
    globalThis.document = {createElement: tag => ({tag})};
    try {updateIndexes(elements, {searchBySeller:{1:'Alice', 2:'Bob'}});} finally {globalThis.document = doc;}
    assert.deepEqual(seller.options.map(x=>x.value), ['Alice','Bob']);
    const base = {search:'x'};
    assert.deepEqual(applyFiltering(base,{},null), {search:'x','filter[seller]':'Alice','filter[date]':'2026','filter[customer]':'John','filter[totalFrom]':'0','filter[totalTo]':'500'});
    const result = applyFiltering(base,{date:'2026'},{name:'clear',dataset:{field:'date'},parentElement:{querySelector:()=>date}});
    assert.equal(date.value,'');
    assert.equal('filter[date]' in result,false);
    assert.deepEqual(base,{search:'x'});
});

test('Sort: none/up/down/none, persistent direction and single active column', () => {
    const date = {name:'sort',dataset:{field:'date',value:'none'}};
    const total = {name:'sort',dataset:{field:'total',value:'none'}};
    const sort = initSorting([date,total]);
    assert.deepEqual(sort({},{}),{});
    assert.deepEqual(sort({}, {}, date),{sort:'date:up'});
    assert.deepEqual(sort({}, {}),{sort:'date:up'});
    assert.deepEqual(sort({}, {}, date),{sort:'date:down'});
    assert.deepEqual(sort({}, {}, date),{});
    sort({}, {}, date);
    assert.deepEqual(sort({}, {}, total),{sort:'total:up'});
    assert.equal(date.dataset.value,'none');
});

test('Pagination: first, previous, next, last, numbered pages, filter changes, zero results', () => {
    const pages = {firstElementChild:{cloneNode(){return this;}}, children:[], replaceChildren(...children){this.children=children;}};
    const fromRow={},toRow={},totalRows={};
    const {applyPagination,updatePagination}=initPagination({pages,fromRow,toRow,totalRows},(el,page,current)=>({page,current}));
    const state = {rowsPerPage:10,page:1};
    assert.deepEqual(applyPagination({},state),{limit:10,page:1});
    updatePagination(95,{limit:10,page:1});
    assert.deepEqual([fromRow.textContent,toRow.textContent,totalRows.textContent],[1,10,95]);
    assert.deepEqual(pages.children.map(x=>x.page),[1,2,3,4,5]);
    assert.equal(applyPagination({},state,{name:'next'}).page,2);
    assert.equal(applyPagination({},state,{name:'prev'}).page,1);
    assert.equal(applyPagination({},state,{name:'last'}).page,10);
    assert.equal(applyPagination({},{...state,page:10},{name:'next'}).page,10);
    assert.equal(applyPagination({},{...state,page:10},{name:'first'}).page,1);
    assert.equal(applyPagination({},{...state,page:7}).page,7);
    updatePagination(95,{limit:10,page:10});
    assert.deepEqual([fromRow.textContent,toRow.textContent],[91,95]);
    assert.equal(applyPagination({search:'none'},{...state,page:10}).page,1);
    updatePagination(0,{limit:10,page:1});
    assert.deepEqual([fromRow.textContent,toRow.textContent,totalRows.textContent],[0,0,0]);
    assert.deepEqual(pages.children,[]);
    assert.equal(applyPagination({search:'none'},state,{name:'last'}).page,1);
    assert.deepEqual(applyPagination({},{rowsPerPage:25,page:5}),{limit:25,page:1});
});
