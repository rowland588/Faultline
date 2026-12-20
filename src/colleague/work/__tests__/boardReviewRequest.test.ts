import {describe,expect,it} from 'vitest';
import {applyBoardReview,boardFollowUp,boardReviewRequest} from '../boardRequest';

describe('Discussing a whiteboard before changing it',()=>{
  it.each([
    'What do you think of that board? Is it good enough for the morning meeting? What would you change?',
    'Luna, could you review the whiteboard?',
    'What would you change on that board?',
    'On that board, what should we change?',
    'Could you suggest changes to that board?',
    'Is this white‑board clear enough for our shift handover?',
    'How would you improve the saved white board?',
    'What is missing from that whiteboard?'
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
    'Yes', 'Go ahead', 'Make changes', 'Do not make those changes.', 'What if you make those changes?',
    'Apply those changes to the report.', 'Show me that version and save it.', 'Approve those changes.'
  ])('leaves unrelated or mixed requests alone: %s',text=>{
    expect(boardReviewRequest(text)).toBe(false);
    expect(applyBoardReview(text)).toBe(false);
  });
});
