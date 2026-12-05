import { expect, it } from 'vitest';
import { attendanceQuestion, attendanceReply, chatSpeaker, meetingRecall } from '../meetingMemory';
import { gatewayTurns, type ColleagueTurn } from '../conversation';

it('rechecks historical attendance and handles changes without guessing', () => {
  const room = ['John — Engineering', 'Rebecca — Finance'];
  expect(attendanceQuestion(room)).toContain('John and Rebecca');
  expect(attendanceReply('yes', room)?.room).toEqual(room);
  expect(attendanceReply('just Rebecca', room)?.room).toEqual([room[1]]);
  expect(attendanceReply('no', room)?.words).toContain('Who');
  expect(attendanceReply('just me', room)?.room).toEqual([]);
  expect(attendanceReply('Rebecca left and Sam joined', room)).toBeUndefined();
});

it('ties recall to attributed, surviving statements in the supplied chat', () => {
  const room = ['John — Engineering', 'Rebecca'];
  expect(chatSpeaker('John thinks the rolls slip', room)).toBeUndefined();
  const text = 'John speaking, the roll slips during startup.';
  const meetingSpeaker = chatSpeaker(text, room);
  expect(meetingSpeaker).toBe('John');
  const turns: ColleagueTurn[] = [{ kind: 'said', id: 'a', at: 1, heard: text, meetingSpeaker },
    { kind: 'typed', id: 'b', at: 2, text: 'Unattributed remark' },
    { kind: 'typed', id: 'c', at: 3, text: 'Withdrawn', meetingSpeaker, struck: true }];
  const recall = meetingRecall('What did John say before?', turns);
  expect(recall).toContain('the roll slips');
  expect(recall).not.toMatch(/Withdrawn|Unattributed/);
  expect(meetingRecall('What did Rebecca say?', turns)).toBe('');
  expect(gatewayTurns(turns, new Map())[0].text).toContain('[John, explicitly identified]');
});
