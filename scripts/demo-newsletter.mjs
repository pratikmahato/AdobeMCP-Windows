/**
 * End-to-end InDesign demo: builds a four-page A4 newsletter in English and Nepali
 * purely through MCP tool calls, then saves the .indd, a print PDF and page images.
 *
 *   npm run demo:id [-- --photo C:\pictures\campus.jpg --out C:\somewhere]
 *
 * The college, people, dates and fees are made up. Without --photo a generated placeholder is used.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { writeNewsletterAssets, writePlaceholderAssets } from './lib/assets.mjs';
import { ROOT, startClient } from './lib/mcp-client.mjs';

/* A4 in mm: 15 mm margins, two 87.5 mm columns with a 5 mm gap, 3 mm bleed. */
const PAGE = Object.freeze({ w: 210, h: 297 });
const M = 15;
const W = PAGE.w - 2 * M;
const GAP = 5;
const TEXT_BOTTOM = 276;
const NAVY = 'cmyk(100,75,25,15)';
const GOLD = 'cmyk(0,25,95,0)';
const TINT = 'cmyk(8,4,0,0)';
const GREY = 'cmyk(0,0,0,65)';
const WHITE = '#FFFFFF';

const COPY = Object.freeze({
  title: 'Campus News',
  tagline: 'हाम्रो कलेज, हाम्रो कथा',
  issue: 'Spring 2027  ·  Issue 1',
  lead: {
    headline: 'A new library opens its doors',
    intro: 'Three floors, two hundred seats and a quiet room with a view of the hills: the new building is ready for students.',
    body: [
      'Students returned this spring to find the scaffolding gone and the lights on. The library took eighteen months to build and replaces two small reading rooms that had been full since the day they opened.',
      'The ground floor is for working together, with round tables and large screens. The first floor holds the main collection. The top floor is silent, and it is already the most popular place on campus in exam week.',
      '“We asked students what they needed, and they asked for space and sockets,” says librarian Maya Sharma. “So we gave every seat its own.”',
      'The library opens at seven every morning and closes at nine in the evening, six days a week. Bring your student card to enter and to borrow books.',
    ],
  },
  contents: [
    ['2', 'Science week', 'Forty projects and one very loud volcano'],
    ['3', 'भर्ना खुला', 'Programmes, seats and fees for the new year'],
    ['4', 'What’s on', 'Dates to keep free this spring'],
  ],
  science: {
    headline: 'Forty projects, one loud volcano',
    intro: 'Science week filled the main hall with models, experiments and a good deal of smoke.',
    caption: 'The volcano erupted every hour, on the hour.',
    body: [
      'For five days the main hall belonged to the science students. Forty teams set up their tables on Sunday morning, and by noon visitors were queuing out of the door.',
      'First prize went to a low-cost water filter made from sand, charcoal and recycled bottles. The team tested it on water from three places in the valley and measured the results in the college laboratory.',
      'Second prize went to a model house that stays warm without a heater. Its builders used double walls filled with straw and a window that faces south.',
      'The loudest applause was for the volcano. It was not part of the competition, but it erupted on time every hour, and the youngest visitors came back for each show.',
      'Next year the fair will also welcome teams from nearby schools. Teachers who would like to take part can write to the science department before the end of the summer.',
    ],
    quote: '“The best question of the day came from a seven-year-old.”',
    speaker: 'Anil Gurung, physics teacher',
    winnersTitle: 'Prize winners',
    winners: [
      ['Prize', 'Project', 'Class'],
      ['First', 'Low-cost water filter', '12 Science'],
      ['Second', 'The house that stays warm', '11 Science'],
      ['Third', 'Counting birds with a phone', '11 Computer science'],
    ],
  },
  nepali: {
    headline: 'नयाँ शैक्षिक सत्रका लागि भर्ना खुला',
    intro: 'विज्ञान, व्यवस्थापन र मानविकी संकायमा आवेदन दिन सकिन्छ।',
    body: [
      'नयाँ शैक्षिक सत्रका लागि भर्ना सुरु भएको छ। इच्छुक विद्यार्थीले कलेजको कार्यालयमा आएर वा वेबसाइटमार्फत आवेदन फाराम भर्न सक्नेछन्।',
      'आवेदनसँगै शैक्षिक प्रमाणपत्रको प्रतिलिपि र दुई प्रति फोटो बुझाउनुपर्छ। प्रवेश परीक्षापछि छनोट भएका विद्यार्थीको नाम सूचना पाटीमा प्रकाशित गरिनेछ।',
      'आर्थिक अवस्था कमजोर भएका तथा उत्कृष्ट अंक ल्याउने विद्यार्थीका लागि छात्रवृत्तिको व्यवस्था छ। थप जानकारीका लागि कार्यालय समयमा सम्पर्क गर्नुहोस्।',
    ],
    tableTitle: 'Programmes and fees',
    rows: [
      ['Programme', 'संकाय', 'Seats', 'Monthly fee'],
      ['Science', 'विज्ञान', '80', 'Rs 6,500'],
      ['Management', 'व्यवस्थापन', '120', 'Rs 5,000'],
      ['Humanities', 'मानविकी', '60', 'Rs 4,200'],
      ['Computer science', 'कम्प्युटर विज्ञान', '40', 'Rs 7,000'],
    ],
    note: 'Sample figures. Fees include the library and laboratory.',
    steps: [
      ['1', 'Fill in the form', 'At the office or on the website.'],
      ['2', 'Bring your papers', 'Certificates and two photos.'],
      ['3', 'Sit the exam', '22 March, 7:30 am.'],
    ],
  },
  events: [
    ['14', 'March', 'Open day', 'Tour the campus, meet the teachers and see the new library. From 10 am at the main gate.'],
    ['22', 'March', 'Entrance exam', 'For all programmes. Arrive by 7:30 am with your admit card and a pen.'],
    ['5', 'April', 'Alumni evening', 'Former students share how they found their first jobs. Tea and snacks are served.'],
    ['13', 'April', 'New Year concert', 'Music and dance from the student clubs to welcome the Nepali new year.'],
    ['28', 'April', 'Sports day', 'Football, volleyball and the teachers’ relay. Families are welcome.'],
  ],
  contact: 'Sample College\nCollege Road, Kathmandu\ninfo@example.com',
  contactNepali: 'हामीलाई भेट्न आउनुहोस्',
});

function readOptions() {
  const { values } = parseArgs({ options: { photo: { type: 'string' }, out: { type: 'string' } } });
  const out = resolve(values.out ?? join(ROOT, 'out', 'newsletter'));
  mkdirSync(out, { recursive: true });
  const photo = resolve(values.photo ?? writePlaceholderAssets(join(out, 'assets')).photo);
  if (!existsSync(photo)) throw new Error(`File not found: ${photo}`);
  return { out, photo, ...writeNewsletterAssets(join(out, 'assets')) };
}

/** First installed font matching every word of one of the queries. */
async function pickFont(c, queries) {
  for (const query of queries) {
    const { fonts } = await c.must('id_list_fonts', { query, limit: 1 });
    if (fonts.length) return fonts[0].name;
  }
  throw new Error(`No font found for: ${queries.join(', ')}`);
}

async function makeStyles(c) {
  const sans = await pickFont(c, ['myriadpro-regular', 'arialmt', 'helvetica']);
  const bold = await pickFont(c, ['myriadpro-bold', 'arial-boldmt', 'helvetica bold']);
  const serif = await pickFont(c, ['minionpro-regular', 'georgia', 'times']);
  const nepali = await pickFont(c, ['nirmalatext', 'nirmalaui', 'kohinoordevanagari-regular', 'devanagari', 'mangal']);
  const nepaliBold = await pickFont(c, ['nirmalatext-bold', 'nirmalaui-bold', 'kohinoordevanagari-semibold', 'devanagari bold', 'mangal']);
  const style = (name, args) => c.must('id_style', { name, ...args });
  await style('Body', { font: serif, size: 10.5, leading: 14, space_after: 1.6, align: 'left', color: '#000000', hyphenate: false });
  await style('Headline', { font: bold, size: 27, leading: 30, color: NAVY, hyphenate: false });
  await style('Intro', { font: sans, size: 12.5, leading: 16.5, color: GREY, hyphenate: false });
  await style('Section', { font: bold, size: 9, leading: 11, tracking: 120, all_caps: true, color: NAVY });
  await style('Small', { font: sans, size: 8.5, leading: 11, color: GREY, hyphenate: false });
  await style('Subhead', { font: bold, size: 12, leading: 15, color: NAVY, hyphenate: false });
  await style('Nepali body', { based_on: 'Body', font: nepali, size: 10, leading: 16 });
  await style('Nepali headline', { based_on: 'Headline', font: nepaliBold, size: 23, leading: 33 });
  await style('Nepali intro', { based_on: 'Intro', font: nepali, size: 12, leading: 18 });
  return { sans, bold, serif, nepali, nepaliBold };
}

/** Layout helpers that remember the page; each returns the y below what it drew. */
function pen(c, page) {
  const text = async (content, x, y, w, style, extra = {}) => {
    const r = await c.must('id_add_text', { page, text: content, x, y, w, paragraph_style: style, ...extra });
    return y + r.h;
  };
  const box = (x, y, w, h, fill, extra = {}) => c.must('id_add_shape', { page, shape: 'rectangle', x, y, w, h, fill, ...extra });
  const picture = (path, x, y, w, h, name) => c.must('id_place_image', { page, path, x, y, w, h, name });
  /** A coloured panel whose text is centred between top and bottom. */
  const panel = (content, x, y, w, h, style, extra = {}) =>
    text(content, x, y, w, style, { h, vertical_align: 'center', ...extra });
  /** Section name over a gold rule across the page, as on every inside page. */
  const section = async (name) => {
    await text(name, M, 13, W, 'Section');
    await box(M, 19, W, 0.8, GOLD);
    return 26;
  };
  return { text, box, picture, panel, section };
}

const columns = Object.freeze({ columns: 2, gutter: GAP, balance_columns: true });

async function cover(c, fonts, { photo }) {
  const { text, box, picture, panel } = pen(c, 1);
  const storyTop = 217;
  const photoBottom = 181;
  await picture(photo, -3, 46, PAGE.w + 6, photoBottom - 46, 'Cover photo');
  await box(-3, -3, PAGE.w + 6, 49, NAVY);
  await box(-3, 46, PAGE.w + 6, 1.6, GOLD);
  await text(COPY.title, M, 8, 130, 'Headline', { size: 46, leading: 48, color: WHITE });
  await panel(COPY.tagline, M, 29, 110, 10, 'Nepali intro', { size: 14, color: WHITE });
  await panel(COPY.issue, 130, 29, PAGE.w - M - 130, 10, 'Small', { size: 10.5, color: WHITE, align: 'right' });

  const y = await text(COPY.lead.headline, M, photoBottom + 7, W, 'Headline');
  await text(COPY.lead.intro, M, y + 1, W, 'Intro');
  const side = { w: 58, x: PAGE.w - M - 58 };
  const h = TEXT_BOTTOM - storyTop;
  await text(COPY.lead.body.join('\n'), M, storyTop, W - side.w - 7, 'Body', { h, size: 9.7, leading: 13, ...columns, name: 'Lead story' });
  await box(side.x, storyTop, side.w, h, TINT);
  await text('In this issue', side.x + 5, storyTop + 5, side.w - 10, 'Section');
  let sy = storyTop + 12;
  for (const [page, title, line] of COPY.contents) {
    const nepali = /[\u0900-\u097f]/.test(title);
    await text(page, side.x + 5, sy, 8, 'Headline', { size: 20, leading: 22 });
    await text(title, side.x + 14, sy, side.w - 17, 'Subhead', nepali ? { font: fonts.nepaliBold, size: 10.5 } : {});
    await text(line, side.x + 14, sy + 5.6, side.w - 17, 'Small', { leading: 10 });
    sy += 15;
  }
}

async function science(c, fonts, { science: picturePath }) {
  const { text, box, picture, panel, section } = pen(c, 2);
  const s = COPY.science;
  let y = await section('Student life');
  y = await text(s.headline, M, y, W, 'Headline');
  y = await text(s.intro, M, y + 1, W, 'Intro');
  const photoBottom = 142;
  await picture(picturePath, M, y + 4, W, photoBottom - y - 4, 'Science picture');
  y = await text(s.caption, M, photoBottom + 2, W, 'Small');
  await text(s.body.join('\n'), M, y + 4, W, 'Body', { h: 199 - y - 4, ...columns, name: 'Science story' });
  y = await text(s.winnersTitle, M, 203, W, 'Subhead');
  await c.must('id_add_table', {
    page: 2, rows: s.winners, x: M, y: y + 1.5, w: W, column_widths: [1, 3, 2], size: 10, cell_inset: 1.5, header_font: fonts.bold,
    header_fill: NAVY, header_color: WHITE, name: 'Winners',
  });
  await panel(`${s.quote}\n${s.speaker}`, M, 243, W, 33, 'Headline', {
    size: 17, leading: 21, color: WHITE, fill: NAVY, inset: 8, space_after: 1,
    runs: [{ match: s.speaker, paragraph_style: 'Small', size: 10, leading: 13, color: GOLD }],
  });
  await box(M, 243, 2.5, 33, GOLD);
}

async function admissions(c, fonts, { books }) {
  const { text, picture, panel, section } = pen(c, 3);
  const n = COPY.nepali;
  let y = await section('Admissions');
  y = await text(n.headline, M, y, W, 'Nepali headline');
  y = await text(n.intro, M, y + 2, W, 'Nepali intro');
  await text(n.body.join('\n'), M, y + 4, W, 'Nepali body', { h: 75 - y - 4, ...columns, name: 'Nepali story' });
  await picture(books, M, 79, W, 62, 'Books');
  y = await text(n.tableTitle, M, 148, W, 'Headline', { size: 18, leading: 22 });
  const table = await c.must('id_add_table', {
    page: 3, rows: n.rows, x: M, y: y + 2, w: W, column_widths: [3, 3, 1.3, 2], column_align: ['left', 'left', 'right', 'right'],
    size: 10, font: fonts.nepali, header_font: fonts.nepaliBold, header_fill: NAVY, header_color: WHITE, cell_inset: 2, name: 'Fees',
  });
  await text(n.note, M, y + 2 + table.h + 2, W, 'Small');
  const stepW = (W - 2 * GAP) / 3;
  for (const [i, [number, title, line]] of n.steps.entries()) {
    await panel(`${number}\n${title}\n${line}`, M + i * (stepW + GAP), 204, stepW, 33, 'Small', {
      fill: TINT, inset: 5, size: 9.5, leading: 12,
      runs: [{ match: number, paragraph_style: 'Headline', size: 20, leading: 22 }, { match: title, paragraph_style: 'Subhead' }],
    });
  }
  const question = 'Questions about admission?';
  await panel(`${question}\nVisit the office from Sunday to Friday, 10 am to 4 pm, or write to info@example.com.`, M, 245, W, 31, 'Body', {
    color: WHITE, fill: NAVY, inset: 6, space_after: 0, runs: [{ match: question, paragraph_style: 'Subhead', color: WHITE }],
  });
}

async function events(c, { hills }) {
  const { text, box, picture, panel, section } = pen(c, 4);
  const bandY = 252;
  let y = await section('What’s on');
  y = await text('Dates to keep free', M, y, W, 'Headline') + 5;
  for (const [day, month, title, line] of COPY.events) {
    await panel(`${day}\n${month}`, M, y, 24, 22, 'Headline', {
      size: 24, leading: 25, color: WHITE, align: 'center', fill: NAVY,
      runs: [{ match: month, paragraph_style: 'Small', size: 10, leading: 12, color: GOLD, align: 'center' }],
    });
    await panel(`${title}\n${line}`, M + 31, y, W - 31, 22, 'Body', {
      runs: [{ match: title, paragraph_style: 'Subhead', size: 14, leading: 18 }],
    });
    y += 27;
  }
  await picture(hills, -3, y + 3, PAGE.w + 6, bandY - y - 3, 'Back picture');
  await box(-3, bandY, PAGE.w + 6, PAGE.h + 3 - bandY, NAVY);
  await box(-3, bandY, PAGE.w + 6, 1.6, GOLD);
  await panel(COPY.contactNepali, M, bandY + 2, 100, PAGE.h - bandY - 2, 'Nepali headline', { size: 19, leading: 28, color: WHITE });
  await panel(COPY.contact, 120, bandY + 2, PAGE.w - M - 120, PAGE.h - bandY - 2, 'Small', { size: 11, leading: 16, color: WHITE, align: 'right' });
}

async function main() {
  const { out, ...pictures } = readOptions();
  const client = await startClient();
  try {
    const doc = await client.must('id_new_document', { width: PAGE.w, height: PAGE.h, pages: 4, margin: M, columns: 2, gutter: GAP, bleed: 3 });
    console.log(`Building ${doc.name}`);
    const fonts = await makeStyles(client);
    console.log(`Fonts: ${Object.values(fonts).join(', ')}`);
    await client.must('id_page_numbers', { position: 'center', font: fonts.sans, size: 9, color: GREY, bottom_offset: 8 });
    await cover(client, fonts, pictures);
    await science(client, fonts, pictures);
    await admissions(client, fonts, pictures);
    await events(client, pictures);
    const file = (name) => join(out, name);
    const pdf = await client.must('id_export_pdf', { path: file('newsletter-print.pdf'), bleed: true, crop_marks: true, overwrite: true });
    await client.must('id_export_pdf', { path: file('newsletter.pdf'), overwrite: true });
    for (let page = 1; page <= 4; page++) await client.must('id_export', { page, path: file(`page-${page}.png`), width: 1240, overwrite: true });
    await client.must('id_save', { path: file('newsletter.indd'), overwrite: true });
    console.log(pdf.problems.length ? `Problems:\n- ${pdf.problems.join('\n- ')}` : 'No problems found.');
    console.log(`Saved in ${out}. The document stays open in InDesign.`);
  } finally {
    await client.close();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
