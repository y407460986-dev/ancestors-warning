// The React pieces (C), rendered to markup on the server (the test environment has no DOM).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChangingText, CheckMark, Disclosure } from './index';

describe('Disclosure', () => {
  it('renders the open panel around one inner wrapper, and nothing when closed', () => {
    const open = renderToStaticMarkup(createElement(Disclosure, { open: true, id: 'panel', className: 'mt-2' }, createElement('p', null, 'Hello')));
    expect(open).toBe('<div id="panel" class="disclosure mt-2" data-state="open" data-animating=""><div class="disclosure-inner"><p>Hello</p></div></div>');
    expect(renderToStaticMarkup(createElement(Disclosure, { open: false }, createElement('p', null, 'Hello')))).toBe('');
  });

  it('Step 12b Q3: with appear=false, a panel open from its first render is there at once, without an entrance', () => {
    const quiet = renderToStaticMarkup(createElement(Disclosure, { open: true, appear: false }, createElement('p', null, 'Hello')));
    expect(quiet).toBe('<div class="disclosure" data-state="open" data-appear="instant"><div class="disclosure-inner"><p>Hello</p></div></div>');
    expect(renderToStaticMarkup(createElement(Disclosure, { open: false, appear: false }, createElement('p', null, 'Hello')))).toBe('');
  });
});

describe('ChangingText', () => {
  it('shows the text in tabular numbers, without a direction the first time', () => {
    const html = renderToStaticMarkup(createElement(ChangingText, { text: '3 people', value: 3 }));
    expect(html).toBe('<span class="changing-text"><span class="changing-text-value">3 people</span></span>');
  });
});

describe('CheckMark', () => {
  it('is a decorative svg tick drawn with one path', () => {
    const html = renderToStaticMarkup(createElement(CheckMark));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('class="check-mark"');
    expect(html).toContain('pathLength="1"');
  });
});
