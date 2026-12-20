import {describe,expect,it} from 'vitest';
import {applyBoardReview,boardFollowUp,boardRethink,boardReviewRequest} from '../boardRequest';

describe('Discussing a whiteboard before changing it',()=>{
  it.each([
    'What do you think of that board? Is it good enough for the morning meeting? What would you change?',
    'Luna, could you review the whiteboard?',
    'What would you change on that board?',
    'On that board, what should we change?',
    'Could you suggest changes to that board?',
    'Is this white‑board clear enough for our shift handover?',
    'How would you improve the saved white board?',
    'What is missing from that whiteboard?',
    'That board feels too busy. How would you simplify it without losing any measures?',
    'We only have five minutes at handover. What would you change on that board?',
    'We have five minutes to decide which line needs support. How would you simplify that board without losing any measures?',
    'How could we make that board easier to read?',
    'Is that board too busy for the morning meeting?',
    'This whiteboard looks cluttered, how can we make it clearer while keeping all the KPIs?',
    'We have just 90 seconds during our shift handover. Would that board work?',
    'How would you simplify that board for a five-minute meeting without dropping any lines?'
  ])('recognises a read-only question: %s',text=>{
    expect(boardReviewRequest(text)).toBe(true);
    expect(boardFollowUp(text)).toBe(false);
    expect(applyBoardReview(text)).toBe(false);
  });

  it.each([
    'Make those changes.', 'Luna, yes, please apply those improvements.',
    'Show me that version', 'Could you show me the revised version please?',
    'OK, go ahead and make those changes.'
  ])('recognises a specific follow-up: %s',text=>{
    expect(applyBoardReview(text)).toBe(true);
    expect(boardReviewRequest(text)).toBe(false);
  });

  it.each([
    'What is a whiteboard?', 'How does the whiteboard work?', 'What would you change?',
    'Is it good enough for the morning meeting?', 'What do you think of the board of directors?',
    'Review that board meeting.', 'What do you think of that board report?',
    'Review the Lever Tree for that board.', 'Could you review the whiteboard in the attached picture?',
    'Review that board for another customer.', 'Don’t review that board.', 'Review the whiteboard and email it.',
    'Review that board. Change Waste to Scrap.', 'Make that whiteboard simpler.', 'Save that board.',
    'That board feels too busy.', 'We only have five minutes at handover.',
    'That board feels too busy. Simplify it without losing any measures.',
    'We only have five minutes at handover. Add another column on that board.',
    'How could we make that board easier to read? Now print it.',
    'Is that board too busy for the morning meeting? Move it to another customer.',
    'We have five minutes with Alex Smith. What would you change on that board?',
    'Personal note about payroll. How would you improve that board?',
    'Is that board too busy for the morning meeting? Keep this private.',
    'Yes', 'Go ahead', 'Make changes', 'Do not make those changes.', 'What if you make those changes?',
    'Apply those changes to the report.', 'Show me that version and save it.', 'Approve those changes.'
  ])('leaves unrelated or mixed requests alone: %s',text=>{
    expect(boardReviewRequest(text)).toBe(false);
    expect(applyBoardReview(text)).toBe(false);
  });
});

describe('Reconsidering advice in the same board review',()=>{
  it.each([
    'Plan covers the full day but good output covers only this shift. Would you still put those together?',
    'Plan covers the whole day but good parts cover just this shift. Would you still put those together?',
    'First-off holds are the first decision. We cannot release parts until Quality clears them. How does that change your design?',
    'How would that change the order?',
    'Our target is for the full week, whereas output is for this shift. Should we still group them together?',
    'Safety comes first. Does this affect your recommendation?',
    'We only have two minutes at handover. Would that change the layout?'
  ])('recognises a design challenge: %s',text=>{
    expect(boardRethink(text)).toBe(true);
    expect(applyBoardReview(text)).toBe(false);
  });

  it.each([
    'Plan covers the whole day.', 'What is a shift?', 'How would that change the price?',
    'Will you release the parts?', 'Put those together.', 'Make those changes.',
    'Show me that version.', 'Would you still put those together? Save it.',
    'Move the target first. How does that change your design?',
    'At another customer we use shifts. How would that change the order?',
    'Plan covers the whole day but Alex has a medical appointment. Would you still put those together?',
    'We cannot release parts until Jane clears them. How does that change your design?',
    'That is confidential. How would that change the order?',
    'Send to a@example.com. How would that change the order?'
  ])('excludes commands and unrelated details: %s',text=>{
    expect(boardRethink(text)).toBe(false);
  });
});
