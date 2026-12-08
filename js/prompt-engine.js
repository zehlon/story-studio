'use strict';
/* Story Studio — deterministic prompt engine.
   Pure functions only: no DOM access, no network, no randomness.
   Given the same settings it always produces the same prompts. */
window.StoryPromptEngine = (() => {
  const D = window.STUDIO_DATA;
  const { fa } = window.StudioUtils;

  /* Audience wording injected into the PRODUCTS line. */
  const audienceText = {
    unspecified: 'Match the intended audience of the references.',
    men: 'Men’s fashion.',
    women: 'Women’s fashion.',
    unisex: 'Unisex fashion.',
    kids: 'Children’s fashion merchandise; no invented child model.',
  };

  /* How the merchandise itself must be presented. */
  const presentationText = {
    reference: 'If a reference is on a human model, preserve that original model, pose and visible styling as a photographic cutout, integrated into the stylized display. If a reference is garment-only, keep it garment-only. Never invent or replace a human model.',
    garment: 'Show garment-only product cutouts or folded displays, without humans, hands or visible mannequins. If the reference is worn, extract the garment faithfully; do not invent hidden details.',
    model: 'Use only the original human model and pose when an on-model reference is supplied; integrate the cutout into the stylized display. If no human appears in the supplied reference, keep the product-only presentation; do not invent a model.',
  };

  /* Product number tag: 1 / ۱ / none. */
  const tag = (state, i) => (state.tagMode === 'en' ? String(i + 1) : fa(i + 1));

  /* Build one complete image-model prompt.
     ids     — product indexes shown in this story (overview: all, detail: one)
     isDetail — true when this story features a single product close-up */
  function build(state, ids, isDetail = false) {
    const s = state;
    const t = D.themes[s.theme];
    const d = t.days[s.day];
    const category = s.mode === 'category';
    const cat = s.category === 'custom'
      ? (s.customCategory.trim() || 'Custom fashion category')
      : D.categories[s.category][1];
    const list = category ? [s.categoryProduct] : ids.map((i) => s.products[i]);
    const n = list.length;

    let heading = isDetail
      ? (s.detailHeadline.trim() || list[0].name.trim() || `مدل ${fa(ids[0] + 1)}`)
      : s.headline.trim();
    let cta = isDetail ? 'برای سایز و موجودی پیام بده!' : s.cta.trim();
    let showPrices = !category && (s.priceMode === 'all' || (s.priceMode === 'details' && isDetail));
    let prices = showPrices
      ? list.map((p, i) => p.price.trim()
        ? `${n > 1 ? 'مدل ' + tag(s, ids[i]) + ': ' : ''}${p.price.trim()}${s.currency ? ' ' + s.currency : ''}`
        : '').filter(Boolean)
      : [];
    let refs = list.map((p, i) => {
      let label = category ? 'Category reference' : `Product ${ids[i] + 1}`;
      return `${label}: ${p.name.trim() || (category ? cat : 'match the uploaded reference in original product order')}${p.url.trim() ? `\nReference URL: ${p.url.trim()}` : ''}${p.notes.trim() ? `\nReference notes: ${p.notes.trim()}` : ''}`;
    }).join('\n');

    let textLines = [
      heading && `Headline: ${heading}`,
      s.countdown.trim() && `Secondary line: ${s.countdown.trim()}`,
      cta && `Call to action: ${cta}`,
      ...prices.map((p) => `Price: ${p}`),
    ].filter(Boolean);

    let textInstruction = s.textMode === 'include'
      ? `Render only the following exact promotional text (if provided), using legible right-to-left Persian typography. Do not translate, reword or add any text. ${textLines.length ? '\n' + textLines.join('\n') : 'No promotional text supplied.'}`
      : s.textMode === 'blank'
        ? 'Do not render promotional text or prices. Reserve clean negative space for a headline at the top, a small secondary line, and CTA at the bottom; leave small price-label areas near items only if requested in the editor notes (never print prices).'
        : 'Do not render promotional text, countdown, CTA or prices; use the available composition for merchandise.';

    let tagText = category || s.tagMode === 'none'
      ? 'Do not add product-number tags.'
      : `Use small ivory product tags displaying exactly ${ids.map((i) => tag(s, i)).join(', ')} in the original product mapping. ${isDetail ? 'Retain the original number from the overview.' : 'One tag per product.'} These tags are the only permitted newly generated text unless promotional text is explicitly requested.`;

    let prompt = [
      `Create a premium vertical 9:16 Instagram Story fashion advertisement, target 1080 x 1920 pixels. Generate ONE standalone image, not a multi-page collage. Use the uploaded product photographs as exact merchandise references.`,
      `THEME: ${t.en} — ${t.palette}; ${t.scene}.`,
      `CAMPAIGN DIRECTION: ${d[1]}. Keep visual continuity with the other stories in this sequence.`,
      `PRODUCTS: ${category ? `Create one single-image category introduction for ${cat}, using only the supplied representative fashion reference. Do not invent additional merchandise, product listings or prices.` : `Display exactly ${n} uploaded product model(s), category: ${cat}. ${n === 1 ? 'Make the single product the dominant hero.' : 'Separate every product clearly; do not repeat or combine garments.'}`} ${audienceText[s.audience]}`,
      `REFERENCE MAPPING:\n${refs}${s.styleUrl.trim() ? `\nSeparate style reference URL: ${s.styleUrl.trim()} (visual direction only, not merchandise).` : ''}\nURLs are reference pointers only; use the actual attached images if URL access is unsupported.`,
      `DISPLAY CONCEPT: ${D.displays[s.display][1]} ${isDetail ? D.detailTypes[s.detailType][1] : n === 1 ? 'Use a single generous centered showcase.' : D.layouts[s.layout][1]}`,
      `BACKGROUND: ${s.backgrounds.length ? s.backgrounds.map((k) => D.backgrounds[k][1]).join('; ') : 'clean theme-colored backdrop with no extra decorative props'}. Treat selected elements as decorative accents; product visibility first.`,
      `MOOD: ${s.moods.length ? s.moods.map((k) => D.moods[k][1]).join('; ') : 'balanced premium studio lighting'}.`,
      `ART DIRECTION: ${D.base}\n${D.fidelity}\n${presentationText[s.presentation]}`,
      tagText,
      `TYPOGRAPHY: ${textInstruction}`,
      `COMPOSITION: Keep the top 14% and bottom 18% clear of essential elements for Instagram interface safe zones. Products must dominate the remaining area. Keep all silhouettes and important reference details unobstructed.`,
      s.extra.trim() && `ADDITIONAL ART DIRECTION: ${s.extra.trim()} (do not override product identity or item count).`,
      `AVOID: ${D.negative}`,
    ].filter(Boolean).join('\n\n');

    return {
      title: category ? 'معرفی دسته' : isDetail ? `جزئیات مدل ${fa(ids[0] + 1)}${list[0].name ? ' · ' + list[0].name : ''}` : 'معرفی محصولات',
      prompt,
      notes: s.textMode === 'blank' ? textLines.join('\n') : '',
      refs: category ? 'عکس نماینده دسته' : ids.map((i) => `عکس مدل ${fa(i + 1)}`).join('، '),
    };
  }

  return { build, tag };
})();
