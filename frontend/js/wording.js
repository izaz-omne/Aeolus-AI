/** The app says AI. A model may still echo old terms from a question; this keeps answers consistent. */
export const sayAi = text => String(text ?? '')
  .replace(/machine[-\u2010\u2011\s]learn(?:ing|ed|t)/gi, 'AI')
  .replace(/\bML\b/g, 'AI')
  .replace(/\b([Aa]) AI\b/g, '$1n AI');
