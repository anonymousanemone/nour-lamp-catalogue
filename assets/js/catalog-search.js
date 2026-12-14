const textConditions = {
  contains: 'Contains',
  excludes: 'Does not contain',
  is: 'Is exactly',
  'is-not': 'Is different from',
  starts: 'Starts with',
  ends: 'Ends with',
  empty: 'Is empty',
  present: 'Has a value'
};

const numberConditions = {
  'num-eq': 'Equals (cm)',
  'num-gt': 'Greater than',
  'num-ge': 'At least',
  'num-lt': 'Less than',
  'num-le': 'At most',
  'num-range': 'Between'
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const isMeasurement = (field) => /\(cm\.?\)$/.test(field);
const normalize = (value) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

function measurement(value) {
  const match = String(value ?? '').trim().match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(?:\s*cm)?$/i);
  return match ? Number(match[1]) : NaN;
}

function matchesFilter(value, { operator, text, number, upper }) {
  const normalized = normalize(value);
  if (operator.startsWith('num-')) {
    const measured = measurement(value);
    if (!Number.isFinite(measured)) return false;

    switch (operator) {
      case 'num-eq': return measured === number;
      case 'num-gt': return measured > number;
      case 'num-ge': return measured >= number;
      case 'num-lt': return measured < number;
      case 'num-le': return measured <= number;
      case 'num-range': return measured >= Math.min(number, upper) && measured <= Math.max(number, upper);
    }
  }

  switch (operator) {
    case 'contains': return normalized.includes(text);
    case 'excludes': return normalized !== '' && !normalized.includes(text);
    case 'is': return normalized === text;
    case 'is-not': return normalized !== '' && normalized !== text;
    case 'starts': return normalized.startsWith(text);
    case 'ends': return normalized.endsWith(text);
    case 'empty': return normalized === '';
    case 'present': return normalized !== '';
    default: return true;
  }
}

function compareRecords(left, right, rules) {
  for (const { field, direction } of rules) {
    let first = String(left.fields[field] ?? '').trim();
    let second = String(right.fields[field] ?? '').trim();
    const numeric = isMeasurement(field);
    if (numeric) {
      first = measurement(first);
      second = measurement(second);
    }

    const firstMissing = numeric ? !Number.isFinite(first) : first === '';
    const secondMissing = numeric ? !Number.isFinite(second) : second === '';
    if (firstMissing && secondMissing) continue;
    if (firstMissing || secondMissing) return firstMissing ? 1 : -1;

    const comparison = numeric ? first - second : collator.compare(first, second);
    if (comparison) return direction === 'desc' ? -comparison : comparison;
  }
  return 0;
}

const form = document.getElementById('catalog-search');
const query = document.getElementById('search-query');
const filterMatch = document.getElementById('filter-match');
const filterRules = document.getElementById('filter-rules');
const sortRules = document.getElementById('sort-rules');
const results = document.getElementById('search-results');
const count = document.getElementById('search-count');
const cards = [...results.querySelectorAll('figure')];
const source = JSON.parse(document.getElementById('search-data').textContent);
const records = source.map((fields, index) => ({
  fields,
  card: cards[index],
  searchText: [cards[index].querySelector('figcaption a').textContent, ...Object.values(fields)].map(normalize).join(' ')
}));
const fields = [...new Set(source.flatMap(Object.keys))];
const control = (rule, name) => rule.querySelector(`[name="${name}"]`);
let filterId = 0;

function updateFilterControls(rule, fieldChanged = false) {
  const field = control(rule, 'field').value;
  const condition = control(rule, 'operator');
  const value = control(rule, 'value');
  const upper = control(rule, 'upper');
  const list = rule.querySelector('datalist');

  if (fieldChanged) {
    const previous = condition.value;
    const options = isMeasurement(field) ? { ...numberConditions, ...textConditions } : textConditions;
    condition.replaceChildren(...Object.entries(options).map(([key, label]) => new Option(label, key)));
    condition.value = Object.hasOwn(options, previous) ? previous : isMeasurement(field) ? 'num-eq' : 'is';
  }

  const operator = condition.value;
  const numeric = operator.startsWith('num-');
  value.type = numeric ? 'number' : 'text';
  value.step = 'any';
  value.closest('label').hidden = operator === 'empty' || operator === 'present';
  upper.closest('label').hidden = operator !== 'num-range';
  rule.querySelector('[data-value-label]').textContent =
    operator === 'num-range' ? 'Lower value (cm)' : numeric ? 'Value (cm)' : 'Value';

  value.removeAttribute('list');
  list.replaceChildren();
  if (operator === 'is' || operator === 'is-not') {
    const values = [...new Set(source.map((record) => record[field]).filter((entry) => normalize(entry)))];
    if (values.length <= 50) {
      list.replaceChildren(...values.sort(collator.compare).map((entry) => new Option(entry)));
      value.setAttribute('list', list.id);
    }
  }
}

function readFilter(rule) {
  const field = control(rule, 'field').value;
  const operator = control(rule, 'operator').value;
  const value = control(rule, 'value');
  const text = normalize(value.value);
  const number = value.valueAsNumber;
  const upper = control(rule, 'upper').valueAsNumber;
  if (operator.startsWith('num-')) {
    if (!Number.isFinite(number) || (operator === 'num-range' && !Number.isFinite(upper))) return null;
  } else if (!text && operator !== 'empty' && operator !== 'present') {
    return null;
  }

  return { field, operator, text, number, upper };
}

function renderResults() {
  const terms = normalize(query.value).split(' ').filter(Boolean);
  const filters = [...filterRules.children].map(readFilter).filter(Boolean);
  const sortRows = [...sortRules.children];
  const sorts = sortRows.map((rule, index) => {
    rule.querySelector('[data-move="-1"]').disabled = index === 0;
    rule.querySelector('[data-move="1"]').disabled = index === sortRows.length - 1;
    return { field: control(rule, 'field').value, direction: control(rule, 'direction').value };
  });

  const matches = records.filter((record) => {
    if (!terms.every((term) => record.searchText.includes(term))) return false;
    if (filters.length === 0) return true;

    const matchesRule = (rule) => matchesFilter(record.fields[rule.field], rule);
    return filterMatch.value === 'any' ? filters.some(matchesRule) : filters.every(matchesRule);
  });
  if (sorts.length) matches.sort((left, right) => compareRecords(left, right, sorts));

  results.replaceChildren(...matches.map((record) => record.card));
  count.textContent = matches.length === 0
    ? 'No matching objects.'
    : `${matches.length} of ${records.length} ${records.length === 1 ? 'object' : 'objects'}`;
}

function addRule(type, focus = false) {
  const template = document.getElementById(`${type}-template`);
  const rule = template.content.firstElementChild.cloneNode(true);
  const field = control(rule, 'field');
  field.replaceChildren(...fields.map((name) => new Option(name)));
  if (type === 'filter') {
    if (fields.includes('Type')) field.value = 'Type';
    rule.querySelector('datalist').id = `filter-values-${++filterId}`;
    updateFilterControls(rule, true);
    filterRules.append(rule);
  } else {
    sortRules.append(rule);
  }
  if (focus) field.focus();
  renderResults();
}

form.addEventListener('input', ({ target }) => {
  const rule = target.closest('[data-filter]');
  if (rule && (target.name === 'field' || target.name === 'operator')) {
    updateFilterControls(rule, target.name === 'field');
  }
  renderResults();
});

form.addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (!button) return;

  if (button.dataset.remove) {
    const row = button.closest('[data-filter], [data-sort]');
    row.remove();
    document.getElementById(`add-${button.dataset.remove}`).focus();
  } else if (button.dataset.move) {
    const row = button.closest('[data-sort]');
    if (button.dataset.move === '-1') row.previousElementSibling?.before(row);
    else row.nextElementSibling?.after(row);
  } else {
    return;
  }
  renderResults();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const panel = document.getElementById('catalog-info');
  if (window.bootstrap && panel.classList.contains('show') && window.matchMedia('(max-width: 991.98px)').matches) {
    window.bootstrap.Collapse.getInstance(panel)?.hide();
    document.querySelector('[aria-controls="catalog-info"]').focus();
  }
});

document.getElementById('reset-search').addEventListener('click', () => {
  form.reset();
  filterRules.replaceChildren();
  sortRules.replaceChildren();
  if (fields.length) addRule('filter');
  else renderResults();
});

for (const type of ['filter', 'sort']) {
  const add = document.getElementById(`add-${type}`);
  add.disabled = fields.length === 0;
  add.addEventListener('click', () => addRule(type, true));
}
if (fields.length) addRule('filter');
else renderResults();
