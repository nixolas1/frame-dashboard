() => {
  document.body.classList.add('art-snapshot');
  const now = new Date();
  // Seconds do not advance the dial until the next whole minute.
  const roundedMinutes = now.getHours() * 60 + 5 * Math.ceil(now.getMinutes() / 5);
  const minute = roundedMinutes % 60;
  const hour = (roundedMinutes % 720) / 60;
  const clock = document.querySelector('.clock');
  const ticks = Array.from({length: 60}, (_, i) =>
    '<path d="M50 5v' + (i % 5 === 0 ? 4 : 1.4) + '" stroke-width="' + (i % 5 === 0 ? 0.85 : 0.45) + '" transform="rotate(' + i * 6 + ' 50 50)"/>'
  ).join('');
  clock.innerHTML = '<svg role="img" aria-label="Clock at last refresh" viewBox="0 0 100 100" style="display:block">' +
    '<g stroke="currentColor" fill="none" stroke-linecap="round">' +
    ticks +
    '<path d="M50 50V24" stroke-width="3.6" transform="rotate(' + hour * 30 + ' 50 50)"/>' +
    '<path d="M50 54V12" stroke-width="1.8" transform="rotate(' + minute * 6 + ' 50 50)"/></g>' +
    '<circle cx="50" cy="50" r="2.2" fill="currentColor"/></svg>';

  const day = document.querySelector('#day');
  const focus = day.querySelector('#focus');
  if (!focus.textContent.trim() || focus.classList.contains('empty')) {
    focus.closest('.focus').hidden = true;
  }
  if (!day.querySelector('#tasks .task-text')) {
    day.querySelector('#tasks').closest('.block').hidden = true;
  }
  if (!day.querySelector('#events .title, #allday li')) {
    day.querySelector('#events').closest('.block').hidden = true;
  }
  if (/^(No events\.|Sin eventos\.)$/.test(day.querySelector('#recap-text').textContent.trim())) {
    day.querySelector('#recap').hidden = true;
  }

  const style = document.createElement('style');
  style.textContent = `
    #day { --dial: 300px; --section-gap: 52px; }
    .bleed #day { --dial: 244px; --section-gap: 36px; }
    #day > header { display: grid; justify-items: center; gap: 32px; }
    #day .clock { padding: 0; }
    #day .clock svg { width: var(--dial); height: var(--dial); }
    #day .block, #day .focus { padding-top: var(--section-gap); }
    #day .focus.with-verse { align-items: center; text-align: center; }
    #day .focus.with-verse + .block { padding-top: calc(var(--section-gap) + 112px); }
    #day.compact .focus.with-verse + .block { padding-top: calc(var(--section-gap) + 48px); }
    #day .block-head { padding-bottom: 14px; }
    #day .events li { padding-block: 16px; }
    #day .eyebrow { text-align: center; }
    #day > [hidden] { display: none; }
    #day > :not(.spacer) { flex-shrink: 0; }
    #day.compact { --section-gap: 18px; }
    #day.compact > header { display: flex; align-items: center; justify-content: space-between; }
    #day.compact .clock svg { width: 190px; height: 190px; }
    #day.compact .events li { padding-block: 8px; }
  `;
  document.head.appendChild(style);
  if (day.scrollHeight > day.clientHeight + 1) day.classList.add('compact');
}
