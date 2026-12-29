// Describe only the built-in models. Uploaded files and private idea text
// never become a student's public caption.
const captions = {
  bench: 'A wooden seat with curved arms beside the path.',
  flowers: 'A patch of pink, purple and cream flowers with golden centres.',
  cherry: 'A cherry tree with a canopy of pink blossoms.',
  lights: 'A string of warm lights above a row of colourful flags.',
  boat: 'A canoe with a single paddle, bobbing on the stream.',
  picnic: 'A checked blanket with a fruit basket and drinks.',
  swing: 'A wooden seat hanging from a pair of ropes.',
  tent: 'An orange tent with an open entrance.',
  kite: 'A red and yellow kite with a trail of tiny bows.',
  books: 'Two shelves of books under a little pitched roof.'
};

export function createTour({names, focus, label = seat => `Student ${seat}`}) {
  const byId = id => document.getElementById(id);
  const board = byId('board'), garden = byId('garden');
  const author = byId('tour-author'), title = board.querySelector('h2');
  const detail = board.querySelector('.explain');
  const emptyTitle = title.textContent, emptyDetail = detail.textContent;
  const pages = byId('tour-pages'), view = byId('tour-view');
  let seat, additions = [], selected = '';
  board.dataset.tour = '';
  author.hidden = false;

  // The canvas also changes view via Reset and the model viewer.
  function syncView() {
    const close = selected && garden.dataset.focusObject === selected;
    view.querySelector('span').textContent = close ? 'Park overview' : 'Show in park';
  }
  new MutationObserver(syncView).observe(garden, {attributeFilter: ['data-focus-object']});
  view.onclick = () => focus(garden.dataset.focusObject === selected ? '' : selected);

  function render(preview = '') {
    const key = preview || selected;
    const student = label(seat);
    const nextAuthor = preview ? `${student} · Preview only` :
      selected ? `Added by ${student}` : `${student} · No additions yet`;
    const nextTitle = key ? names[key] : emptyTitle;
    // Repeated state polls should not re-announce an unchanged selection.
    if (author.textContent !== nextAuthor || title.textContent !== nextTitle) {
      author.textContent = nextAuthor;
      title.textContent = nextTitle;
      detail.textContent = key ? captions[key] : emptyDetail;
    }
    byId('tour-controls').hidden = !selected || !!preview;
    pages.hidden = additions.length < 2;
    byId('tour-index').textContent = pages.hidden ? '' :
      `${additions.indexOf(selected) + 1} of ${additions.length}`;
    syncView();
  }

  function step(direction) {
    if (additions.length < 2) return;
    const index = additions.indexOf(selected);
    selected = additions[(index + direction + additions.length) % additions.length];
    render();
    focus(selected);
  }
  byId('tour-prev').onclick = () => step(-1);
  byId('tour-next').onclick = () => step(1);

  return {
    update(items, student, preview) {
      additions = items.filter(item => item.seat === student &&
        Object.hasOwn(captions, item.object)).map(item => item.object);
      if (seat !== student || !additions.includes(selected)) selected = additions[0] || '';
      seat = student;
      render(preview);
      return selected;
    }
  };
}
