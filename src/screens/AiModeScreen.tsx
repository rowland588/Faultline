import {MarkPhoto} from '../ui/PhotoTool';
import { photoDraft, followupDraft, keepQuestion, recoverQuestion } from '../lib/photoDraft';
import {showProof} from '../colleague/work/reviewFiles';
import {filingRequest,fileFromChat,filedProof} from '../colleague/work/collection';
import {manufacturingBrief} from '../colleague/manufacturing';
import {VoicePhoto} from '../colleague/VoiceThread';
import {opensPartnerWalk,startPartner} from '../colleague/walkPartner';
import { earlierDecks, editionInputs, reportInputs } from '../lib/data/earlierDecks';
import { selectEdition } from '../lib/data/mediaEdition';
import { availableBooks, captureWork, pendingRequest, prepareWork, recoveredDocument, retryWords, sameFiles, workChanged, workRef, type PreparedWork } from '../colleague/workBrief';
import { conversionSource } from '../colleague/creationPlan';
import { instrumentGap, draftLabels } from '../colleague/manufacturingDesign';
import { documentDesign, fitDocumentSections } from '../colleague/documentDesign';
import { followTrial, readTrial, trialRequest, trialTranscription, type TrialReading } from '../colleague/paperTrial';
import { TrialReadings } from '../colleague/TrialReadings';
import { requestedOrder, sequenceRequest } from '../lib/data/programmeSequence';
import { cadence, changeCadence } from '../lib/data/programme';
import { revisesEvidence, evidenceInstructions, experimentDepartment, experimentInstructions, experimentRequest } from '../lib/data/programmeExperiment';
import { handoverQuestion, needHandover } from '../colleague/programmeHandover';
import { comparesTrials, trialQuestion } from '../colleague/programmeTrial';
import { comparisonEvidence, asksAboutProgramme, needProgramme, programmeEvidence } from '../lib/data/programmeReview';
import { programmeSource } from '../capabilities/programmeSource';
import { strategyIntent } from '../lib/data/strategy';
import { strategySource } from '../capabilities/strategySource';
import { openDocumentRevision, revisionContext } from '../colleague/documentRevision';
import { columnQuestion } from '../lib/immediate/lossReport';
import { LunaPaused } from '../colleague/LunaPaused';
import { briefingRequest } from '../colleague/presentAsk';
import {MyWork} from '../colleague/work/MyWork';
import {boardChatIdentity,boardClient,chatBoardBrief,sameBrief} from '../colleague/work/chatBoard';
import type {DesignDoor,DesignRequest} from '../colleague/work/homeDesign';
import {boardReviewRequest,boardFollowUp,savedBoardRequest} from '../colleague/work/boardRequest';
import {continuedBoardRequest,homeDesignRequest} from '../colleague/work/workspaceDraft';
import { demoAnswer, demoStart, demoVoiceChoice, startDemo, type RoomDemo } from '../colleague/roomDemo';
import { RoomDemoStage } from '../colleague/RoomDemoStage';
import type { ReportSection } from '../lib/data/outputs';
import { unfinishedStudy } from '../colleague/studyDelivery';
import { draftsOf } from '../capabilities/draftStore';
import { cardAnswer, documentPlace, meetingOpener, onlyAsksToDraft } from '../colleague/voiceBrief';
import { standaloneForm, chatDocumentSources, allFilesSelected, hasSourceContent, namesFile, pickAuthorSources, requestedPhotoLabels, selectedRead, scopedOutput, selectPhotoTurns, sourceQuestion, type AuthorSource } from '../colleague/documentGrounding';
import { chartNow, latestSaved, textDocument } from '../lib/data/outputs';
import { visualDraftGap, discussionGap, presentationKind, documentPurpose, exportWrittenDocument, libraryDocument, reportTopicQuestion, trainingDraftGap, visualRevision, writeDocumentDraft, writingFromReply, writingGuidance, writingRequest } from '../colleague/knowledgeDocuments';

import { LibraryPlayer } from '../colleague/LibraryPlayer';
import type { KeptMedia } from '../colleague/mediaLibrary';
import { ASK_SOURCE_ONCE, FORMAT_ASK, FORMAT_CHIPS_DRAFT, FORMAT_CHIPS_UPLOAD, formatTitle } from '../colleague/conversationalDocs';
import { PhotoReadingCard } from '../colleague/photoDocs/ReadingCard';
import { turnStudy } from '../colleague/turnStudy';
import { takePhotoDocumentTurn } from '../colleague/photoDocs/turn';
import { connectDashboardWorkbook, DashboardLinkNeeded, freezeDashboard, refreshDashboard, trackingAnswer, wantsLiveTracking } from '../colleague/dashboardTracking';
import { dashboardEdit, multiPageEdit } from '../colleague/dashboardDesignEdit';
import { asksForDisplayedPlan, displayedPlanAnswer, openDashboardContext } from '../colleague/openDashboardContext';
import { ArtifactPreview, VisualWorkspace } from '../colleague/VisualWorkspace';
import { MissingVisualEvidence, artifactRef, dashboardFromChat, dashboardRequest, findingLine, galleryRef, requestByReply, savedDashboardWords, visualsOf, type VisualOutputs, type WorkRef } from '../colleague/visualWork';
import { htmlArtifactsOf, standingArtifacts, type StandingArtifact, type HtmlArtifact } from '../colleague/htmlArtifacts';
import { LunaGlobe } from '../colleague/LunaGlobe';
import { clearCalendarQuestion, legacyWorkbookReceipt } from '../colleague/workbookReceipt';
import { studyChange, reviseObservationSheet, studyDescription } from '../colleague/observationSheet';
import { visibleFollowUps } from '../colleague/followUpSuggestions';
import {LocationControl} from '../ui/LocationPicker';
import {workLocation,placeLunaSubject,resumeLunaSubject} from '../lib/workLocation';
import {isAreaPlace} from '../lib/areaPlace';
import type {Project, Workspace as LocationWorkspace} from '../types';
import { historyState } from '../state/navHistory';
import { ActionsFromSource, CreateAction } from '../ui/ActionFollowUp';
import type { ActionSource } from '../lib/actionSources';
/* AI MODE — the conversation with the colleague (8 November; the shared contract §3; src/colleague).
 *
 * Rowland, 8 November: two modes over ONE application. Manual Mode is the app as built and needs no AI; AI Mode is a
 * conversation in which Claude works Faultline only through the approved capabilities (src/capabilities) — the same
 * readers, tool modules and writers the pages use. So this page is a working conversation, not a chat toy:
 *   centre   the conversation — the person's words, photos and talk; the colleague's answer with, under it, every step it
 *            took ("Problems on the register — 4 open on Line 3", the records as chips that open Manual Mode), a figure
 *            it was not sure of as Check this, and up to three follow-ups; a WRITE as a card — what it will do, Do it ·
 *            Not now — and nothing writes without the tap;
 *   left     (a desk) the hamburger drawer — New chat, Chats, Projects (Luna work folders), Library (files);
 *   right    (a desk; a sheet on a phone) the CONTEXT: what it is on now (the thread, its place as chips, its notes each
 *            saying how it is known), what is parked (Back to this), and the Sources — every record read or changed.
 * The composer is Line Talk's (tools/talk/hearing — the phone's own speech recognition — and talkPictures for photos).
 * Opened from a line or a project (#/ai?line= / ?project=) a new conversation starts there. Off (the account menu's
 * switch), it says so with the way to turn it on.
 *
 * WHICH RECORD: a study of tool `talk`, facts.colleague (no new table). WHERE IT SHOWS: here; the door is the top bar's
 * Ask Luna (src/colleague/AiDoor), never a line of the menu. */
import { createContext, memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { deskWide, OPEN_EVENT, peekPendingOpen, setLunaPanel, takePendingOpen, SAY_EVENT, peekPendingSay, takePendingSay, VOICE_EVENT, takePendingVoice, resumeConversation, setPendingWalk, peekPendingWalk, takePendingWalk } from '../colleague/lunaPanel';
import { openSearch } from '../ui/JumpTo';
import { isEnvRoute, onChats, onShowInEnvironment } from '../colleague/environment';
import { scopeOf } from '../lib/scope';
import { currentChatOnly } from '../colleague/projectRecall';
import { earlierProjectMessages, conversationFocus, drawWhatWasAsked, firstConversationRound, noteConfirmed, prepareCall, recordStep } from '../colleague/turnRules';
import { createPortal } from 'react-dom';
import { LUNA_BAR_SLOT } from '../ui/ContextBar';
import { displayStudies } from '../lib/displayStudies';
import { getStudy, listWorkspaces, onDataChange, patchStudy, putBlob, putStudy } from '../db';
import { useSession } from '../cloud/session';
import { displayName } from '../cloud/team';
import { useAccess } from '../cloud/access';
import { uid } from '../lib/ids';
import { isoDay, niceDay, todayISO } from '../lib/weeks';
import { nav, navReplace, parseRoute, useRoute, type Route } from '../state/useRoute';
import { useFactoryLinesRead } from '../lib/useFactoryLines';
import { useProjects } from '../lib/useProjects';
import { Icon, type IconName } from '../ui/Icon';
import { MoreMenu, type MoreItem } from '../ui/parts';
import { Fold } from '../ui/Fold';
import { Sheet, SheetRow } from '../ui/Sheet';
import { PreferencesSheet } from '../ui/PreferencesSheet';
import { ProviderSetting } from '../colleague/ProviderSetting';
import { attendanceQuestion, attendanceReply, chatSpeaker, meetingRecall } from '../colleague/meetingMemory';
import { learnFromMethodFeedback, observeMethodUse, practiceHint } from '../colleague/practiceMemory';
import { preferencesText } from '../lib/preferences';
import { Ear, NOTHING_HEARD, joinWords, recognitionOf, troubleSaid, type Trouble } from '../tools/talk/hearing';
import { pictureForAssistant } from '../tools/talk/talkPictures';
import { photoLabels } from '../tools/talk/talk';
import { TALK_LIMITS } from '../tools/talk/talkAssist';
import { useBlobUrl } from '../lib/useBlobUrl';
import { capabilityByName, previewCall, runCall } from '../capabilities/registry';
import { approveJobWrites } from '../capabilities/job';
import type { CapCall, CapCtx, CapRef, ColleagueDraft, ColleagueJob } from '../capabilities/types';
import { JobList } from '../colleague/JobList';
import { KeepUpNews } from '../colleague/KeepUpNews';
import { ServerJobNews } from '../colleague/ServerJobNews';
import { handOpenJobToServer } from '../colleague/serverJobHandoff';
import { serverJobSaid, shouldHandOff, type ServerJobRow } from '../colleague/serverJobClient';
import { StandingDigestNews } from '../colleague/StandingDigestNews';
import { StandsNews } from '../colleague/StandsNews';
import { asksForChatRecall, previousWalkQuestion, referencesReview, walkReference } from '../colleague/conversationWindow';
import { jobOpen, jobStands, stepsOpenSaid } from '../colleague/job';
import { runningMeasure } from '../capabilities/operate';
import { fastCall } from '../colleague/fastPath';
import { helloSaid } from '../colleague/hello';
import { runWork } from '../colleague/work/tracker';
import { AssociateHome } from '../colleague/AssociateHome';
import { accountName, greetName } from '../lib/greetName';
import { usedOf } from '../colleague/turnRules';
import { evidenceFor, nextStep, routeOfTask, type TaskStep } from '../capabilities/task';
import { WORK_PANE, paneSrc } from '../lib/pane';
import { WorkContext, EnvStart } from '../colleague/WorkContext';
import { captured, metricsOf, missing, toolTitle, valueWords } from '../capabilities/drafts';
import { studyHref } from '../lib/studyLinks';
import { can as canAt } from '../lib/access';
import {
  HOW_WORD, MODE_WORD, WHO, workedInCode, appendAction, appendTurn, changeThreads, changeTurn, conversationTitle, currentThread, factsOfConversation, conversationInput,
  isConversation, newConversation, parkedThreads, setCurrent, setSessionFocus, sourcesOf, turnsOfConversation, requestHistory, unansweredTurns, uniqueRefs,
  type ColleagueTurn, type Thread, type ThreadScope, type Used,
} from '../colleague/conversation';
import { isNote, noteDayBreak, noteDayLabel, noteKeeps, placeAlready, placeOffer, recordsRoom, startsNote, stopsRoom, wantsDocument } from '../colleague/note';
import { WalkCamera } from '../colleague/WalkCamera';
import { LiveWalkBar } from '../colleague/LiveWalkBar';
import { WalkButtons, customerHistory, incomingChat, visibleChat } from '../colleague/WalkButtons';
import { walksIn, continueLabel, placeAnswer, planWalk, readWalkChoice, readWalkIntent, saysNo, saysYes, walkWelcome, type WalkRef, type WalkReply, type WalkStart } from '../colleague/walks';
import { attachPhotoCaption, decideWalk, fitWalkPhoto, readWalkCue, walkPhotoRecord, walkReceipt, type WalkVoiceMode } from '../colleague/liveWalk';
import { JOB_WRITES_BATCH, colleagueLoop, invokeColleague, type Prepared, type Step } from '../colleague/colleagueAsk';
import { fastChatKind } from '../tools/colleague/colleagueAssist';
import { aiModeOn, useAiMode, useDeviceFlag } from '../colleague/aiMode';
import { CONVERSATION_KEY, SPEAK_KEY, canSpeak, inEchoWindow, isSpeaking, onSpeaking, saidLately, queueActive, queueClose, queuePush, queueStart, speak, speakGreeting, stopSpeaking, warmVoice } from '../colleague/voice';
import { conversationAct, discussionOnly, reportInputOf } from '../colleague/acts';
import { VoiceMode } from '../colleague/VoiceMode';
import { ConversationMode } from '../colleague/ConversationMode';
import { ConversationArtifactCard } from '../colleague/ConversationArtifact';
import { artifactRefs } from '../colleague/conversationArtifact';
import { enterConversationMode } from '../colleague/lunaPanel';
import { afterProgress, forSpeech, isEcho, isEchoTail, nextChunks, TAKING_DOWN, turnEnd, turnWait, voiceCommand, voiceOpening, voiceStep } from '../colleague/speech';
import { handoverRequest, savedHandover, handoverScopeQuestion, actionScopeQuestion } from '../colleague/savedHandover';
import { navigationIntent, recordMatches } from '../colleague/voiceNavigation';
import { resumeIntent } from '../colleague/resume';
import { pickRecall, recallIntent, recallNone, recallSays } from '../colleague/recall';
import { finishWalkReport, isControl as walkControl, walkReportTurn } from '../colleague/walkReport';
import { handOverTurn } from '../colleague/handOver';
import { handOverIntent } from '../colleague/handIntent';
import { ContinueChip, lastChatOf, type LastChat } from '../colleague/ContinueChip';
import { describePage } from '../colleague/pageLens';
import { listenWhileSpeaking, useAudioRoute, useVoicePrefs } from '../colleague/voicePrefs';
import {
  EARCON_KEY, FLOOR_LIMIT, HeadsetButton, SAY_TO_ANSWER, ScreenKeeper, buttonSaid, cardPrompt, earcon, floorCheck, jobBatchCardPrompt, keepSaid, phaseOf, pressAction,
  realEnv, reopenAfterSpeech, shouldBargeIn, unspoken, type ButtonState, type CheckItem, type KeepState,
} from '../colleague/floor';
import { leftSaid, useTimers } from '../colleague/timers';
import { useReminders } from '../colleague/reminders';
import type { ToolStudy } from '../lib/study';
import type { CapResult } from '../capabilities/types';
import { factoryDraftFor, takeDocument } from '../capabilities/factoryBuild';
import type { FactoryOp } from '../capabilities/factoryDraft';
import { readFactoryDocument } from '../colleague/factorySource';
import { keepMachineDoc, type DocKind } from '../lib/manual/store';
import { machineOntoLine } from '../lib/lines';
import { settleWorkbooks } from '../capabilities/workbook';
import { workbooks, workbookId, type Progress } from '../lib/workbook/client';
import type { ColleagueWorkbook } from '../capabilities/types';
import { FactoryDocSheet, FactoryDraftBox, type DocPicked } from '../colleague/AiFactory';
import { photoSaid, placeSaid, type WalkFacts, type WalkStop, type WalkTurn } from '../lib/walk';
import { VideoRecorder, videoCaptureSupported } from '../tools/video/VideoRecorder';
import { sourcesForChat, artifactsInHand, outputsOfConversation, ownerFor } from '../capabilities/data';
import { importDowntimeUnlessLossTook, keepWorkbookCopy } from '../lib/workbook/carry';

import { ChartCard, ReplyCharts, ReportCard, ReportDocument, ResultTable } from '../colleague/AiOutputs';
import { figuresSaid, markFigures } from '../colleague/figureCheck';
import { liveEntries, readNotebooks, strikeMeaning, type Notebook } from '../colleague/notebook';
import { getWorkspace } from '../db/workspaces';
import { DraftStatus, useChatHandoff } from '../colleague/work/Handoff';
import { customerKey } from '../lib/customers';
import { activeClientNow, chosenClient, clientScope, onActiveClient, useClientScope, useStoredClient } from '../lib/activeClient';
import { acceptsOffer, dashboardAsked, GRAPH_OFFER, graphAsked, graphsRequested, resultToDraw } from '../colleague/autoChart';
import { formatSelection, offeredResults, presentationOutputs, presentWholePack, asksWhichLoss, recordedLossChoices, PRESENT_ASK, PRESENT_CHIPS, presentLead, presentOffer, presentOffered } from '../colleague/presentAsk';
import { MicrosoftPicker } from '../colleague/MicrosoftPicker';
import { LunaFiles } from '../colleague/LunaFiles';
import { dashboardShelfHref, dashboardWorkHref } from '../colleague/dashboardNavigation';
import { DashboardSourceSheet } from '../colleague/DashboardSourceSheet';
import { LunaDrawer } from '../colleague/LunaDrawer';
import { displayWorkspaces, displayPaceLines } from '../lib/displayLines';
import { allProjects, ensureProjectFolder } from '../db/projects';
import { LunaProjectOverview } from '../colleague/LunaProjectOverview';
import { newLunaFolder, customerOfChat, customerOfFolder, folderIdOf, isLunaFolder, type LunaFolderFacts } from '../colleague/lunaFolder';
import { sayReceipt, speakReady, speakColumn, attachWorkbook, attachWorkbooks, importDowntime, attachLossShift } from '../colleague/attachWorkbook';
import { answerMakerRate, speakMakerRate } from '../colleague/makerRateFlow';
import { attachDocument, isChatDocument } from '../colleague/attachDocument';
import type { FileOrigin, Source } from '../lib/data/sources';
import { changedSaid } from '../colleague/knows';
import { ConnectSheet, type ConnectStep } from '../colleague/ConnectSheet';
import { WhoseSheet } from '../colleague/WhoseSheet';
import { ConnectionAbilities } from '../colleague/ConnectionAbilities';
import type { ConnectionKind } from '../lib/data/connectionAbilities';
import { fetchLink, fileLinkIn, linkKind } from '../lib/fileLink/link';
import { LINK_FILE_EVENT, takeLink } from '../lib/fileLink/pending';
import { houseRulesText } from '../lib/data/investigation/houseRules';
import { houseRulesNow, loadHouseRules } from '../lib/data/investigation/houseRuleStore';

// Local 24-hour time. Avoid constructing a locale formatter per turn on every stream update.
function hhmm(ms: number) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}
/** A day rule in a note, before the first line of that day. An ordinary chat is unchanged. */
function withNoteDay(turns: readonly { at: number }[], takingDown: boolean, i: number, row: JSX.Element): JSX.Element[] {
  const t = turns[i];
  if (!t || !takingDown || !noteDayBreak(i === 0 ? undefined : turns[i - 1].at, t.at)) return [row];
  return [<li key={'day-' + isoDay(t.at)} className="note-day" data-note-day>{noteDayLabel(t.at)}</li>, row];
}
const longDay = () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const QUIET_MS = 6000;
/** How long after Luna stops before the microphone opens again (her speaker still ringing, its end said a little early). */
const REOPEN_AFTER_MS = 600;
/** How long words judged to be Luna's own are remembered, for their end arriving late. */
const ECHO_LATE_MS = 4000;
const isDesk = () => { try { return window.matchMedia('(min-width: 1100px)').matches; } catch { return true; } };

/* ======================================================================== the page */

/** AI Mode's screen. Mounted once by colleague/LunaHost and kept alive across the app (docs/LUNA-WORKSPACE.md W1): `route` is the last
 *  address it was shown at, `shown` whether it is on screen now (it writes the address only then), `slot` where it is drawn. With AI
 *  Mode off the router draws it alone, saying so. */
export function AiModeScreen({ route: given, shown = true, slot = 'page', page, hall = false }: { route?: Route; shown?: boolean; slot?: 'page' | 'panel'; page?: Route; hall?: boolean } = {}) {
  const here = useRoute();
  const route = given ?? here;
  const on = useAiMode();
  /* beside a page (the panel, docs/LUNA-WORKSPACE.md W2): the page's line or project starts a new conversation, and Luna is told what
     is on the screen beside her */
  const pageScope = page ? scopeOf(page) : undefined;
  const { lines, read: linesRead } = useFactoryLinesRead();
  const { projects } = useProjects();
  const lineQ = route.query.get('line') ?? '';
  const projectQ = route.query.get('project') ?? '';
  const [all, setAll] = useState<ToolStudy[] | null>(null);
  const [artifacts, setArtifacts] = useState<StandingArtifact[]>([]);
  const [folders, setFolders] = useState<ToolStudy[] | null>(null);
  const listRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++listRequest.current;
    const [studies, methods, factory, placement] = await Promise.all([displayStudies(), allProjects(), displayWorkspaces(), displayPaceLines()]);
    const customers = clientScope(factory, placement, '');
    const nextArtifacts = await standingArtifacts(studies);
    if (listRequest.current !== request) return;
    setArtifacts(nextArtifacts);
    setAll(studies.filter(isConversation).sort((a, b) => b.updatedAt - a.updatedAt));
    const folders = studies.filter(isLunaFolder);
    const represented = new Set(folders.map(f => (f.facts as LunaFolderFacts).faultlineProjectId ?? f.id));
    for (const method of methods) {
      if (represented.has(method.id)) continue;
      const names = customers.projectClients(method.id);
      const folder = newLunaFolder({ id: method.id, name: method.name, at: method.createdAt, ownerId: method.ownerId, client: names.length === 1 ? names[0] : undefined });
      folders.push({ ...folder, facts: { ...folder.facts, faultlineProjectId: method.id, projectArchivedAt: method.archivedAt } as LunaFolderFacts });
    }
    setFolders(folders.sort((a, b) => b.updatedAt - a.updatedAt));
  }, []);
  useEffect(() => { void load(); return onDataChange(() => void load()); }, [load]);
  /* WHICH CONVERSATION — the one the address names, else a new one; a session key keeps a conversation's working state
     while its first Send makes its record (the address is then quietly given its id, for a reload) */
  const [open, setOpen] = useState<{ key: string; id?: string; note?: boolean; walk?: WalkStart }>(() => {
    /* a walk asked for full screen (goWalk with full, "start a walk in full screen") opens here, in the hall, as a walk */
    const pw = hall ? peekPendingWalk() : undefined;
    if (pw) return { key: uid(), ...(pw.id ? { id: pw.id } : { note: true }), walk: pw.walk };
    const asked = route.query.get('c') ?? peekPendingOpen(); return { key: uid(), ...(asked ? { id: asked } : {}) };
  });
  useEffect(() => { if (hall) takePendingWalk(); }, [hall]);
  const folderQ = route.query.get('folder') ?? '';
  const projectView = route.query.get('projectView');
  const [overviewId, setOverviewId] = useState<string | undefined>(() => projectView ? folderQ : undefined);
  useEffect(() => { if (projectView && folderQ) setOverviewId(folderQ); }, [projectView, folderQ]);
  const [viewFolder, setViewFolder] = useState<string | undefined>(() => folderQ || undefined);
  const [listSheet, setListSheet] = useState(false);
  useEffect(() => {
    if (!shown || here.name !== 'ai' || here.query.get('drawer') !== 'chats') return;
    const query = new URLSearchParams(here.query);
    query.delete('drawer');
    navReplace('/ai' + (query.size ? '?' + query : ''));
    setListSheet(true);
  }, [shown, here]);
  /* 24 November — ChatGPT ☰ left drawer: past conversations one click. At a desk the list is open by default (kept if the person puts it
     away); on a phone the env bar’s hamburger opens the same list as a left drawer. Never buried in ⋯. */
  const [listOn, setListOn] = useState(() => {
    try {
      const v = localStorage.getItem('fl-ai-list');
      if (v === '0') return false;
      if (v === '1') return true;
    } catch { /* this visit */ }
    return typeof window !== 'undefined' && window.matchMedia('(min-width: 1100px)').matches;
  });
  const dashboardVisit = slot === 'page' && here.name === 'ai' && here.query.get('from') === 'dashboards' && !!here.query.get('work')?.startsWith('artifact:');
  const showList = useCallback((busy: boolean) => {
    const choosingData = document.querySelector('.luna-source-flow, [data-ms-picker]');
    if (busy || dashboardVisit || choosingData || slot !== 'page' || !deskWide()) { setListSheet(true); return; }
    setListOn(v => {
      const next = !v;
      try { localStorage.setItem('fl-ai-list', next ? '1' : '0'); } catch { /* this visit */ }
      return next;
    });
  }, [slot,dashboardVisit]);
  useEffect(() => onChats(() => showList(false)), [showList]);
  const shownRef = useRef(shown); shownRef.current = shown;
  const slotRef = useRef(slot); slotRef.current = slot;
  /* THE WALKS (10 December): the buttons, and the words "continue our walk in U3 divider" — see colleague/walks */
  const cs = useClientScope();
  const localChats = useMemo(() => customerHistory(all, cs, viewFolder), [all, cs, viewFolder]);
  const { session, loading: sessionLoading } = useSession();
  const historyStateForSwitch = { cs, all, folders, openId: open.id, viewer: session?.user.id };
  const switchRef = useRef(historyStateForSwitch);
  switchRef.current = historyStateForSwitch;
  const localChatsRef = useRef(localChats); localChatsRef.current = localChats;
  const walkList = useMemo(() => walksIn(localChats), [localChats]);
  const walkListRef = useRef(walkList); walkListRef.current = walkList;
  /* "CONTINUE: <last conversation>" on a new, empty chat (10 December, colleague/ContinueChip) — the same pick as the words "continue" */
  const hereLine = pageScope?.kind === 'line' ? pageScope.wsId : lineQ || undefined;
  const hereProject = pageScope?.kind === 'project' ? pageScope.projectId : projectQ || undefined;
  const lastChat = useMemo(() => lastChatOf(localChats, { lineId: hereLine, projectId: hereProject }), [localChats, hereLine, hereProject]);
  const [walkAsk, setWalkAsk] = useState<{ kind: 'choose'; place: string; walks: WalkRef[] } | { kind: 'offer'; place: string } | null>(null);
  const walkAskRef = useRef(walkAsk); walkAskRef.current = walkAsk;
  /* a conversation asked for from a page (the case file's Continue with Luna, W4) — opened in the panel */
  useEffect(() => { takePendingOpen(); }, []);
  /* the house rules for reports (lib/data/investigation/houseRules), read from this device once, so every question carries them */
  useEffect(() => { void loadHouseRules().catch(() => undefined); }, []);
  useEffect(() => {
    const on = (e: Event) => { const id = (e as CustomEvent<string>).detail; takePendingOpen(); if (id) setOpen(o => (o.id === id ? o : { key: uid(), id })); };
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, []);
  /* a conversation named by the address while the screen is alive (a link to #/ai?c=…, the exam's Open the exam conversation) — opened */
  const cQ = route.query.get('c') ?? '';
  const lastC = useRef(cQ);
  // A saved chat URL carries only its conversation ID. Re-establish the
  // project in the drawer before New chat, with the same checks as a link
  // opened while switching customers. Never trust a folder from a URL here.
  const restoringChat=!!cQ && cQ===open.id && !folderQ && slot==='page' && shown &&
    parseRoute(window.location.hash).query.get('c')===cQ;
  const scopeReady=!sessionLoading && !!(cs.ready && all && folders);
  const restoredChat=restoringChat && scopeReady ? visibleChat(cQ,{viewer:session?.user.id,cs,all,folders}) : undefined;
  const restoredFolder=restoredChat && folderIdOf(restoredChat);
  // The conversation can render before its owner and the project list resolve.
  // Don't start an unfiled chat during that interval, or trust a URL as authority.
  const newChatPending=restoringChat && (!scopeReady || viewFolder!==restoredFolder);
  useEffect(() => {
    if (restoringChat && scopeReady && parseRoute(window.location.hash).query.get('c')===cQ)
      setViewFolder(restoredFolder);
  },[restoringChat,scopeReady,restoredFolder,cQ]);
  useEffect(() => {
    if (cQ && cQ !== lastC.current && cQ !== open.id) setOpen({ key: uid(), id: cQ });
    lastC.current = cQ;
  }, [cQ, open.id]);
  const lastFolder = useRef(folderQ);
  useEffect(() => {
    if (folderQ !== lastFolder.current) {
      setViewFolder(folderQ || undefined);
      // A direct project link replaces the previous conversation even when
      // the host stays mounted. Changing only the drawer leaves its chat active.
      if (folderQ && !cQ) setOpen({key:uid()});
    }
    lastFolder.current = folderQ;
  }, [folderQ,cQ]);
  /* arriving from another line or project while AI Mode is open (the door pressed on a line's page with the page kept): a new
     conversation on it — never the one in hand carried on under a place it was not about (9 November) */
  const placeQ = lineQ || projectQ ? `${lineQ}|${projectQ}` : '';
  const lastPlace = useRef(placeQ);
  useEffect(() => {
    if (placeQ && placeQ !== lastPlace.current) setOpen({ key: uid() });
    lastPlace.current = placeQ || lastPlace.current;
  }, [placeQ]);
  const workspaceRequest=useRef(false);
  useEffect(()=>{
    if(!shown || here.name!=='ai' || here.query.get('workspace')!=='open')return;
    workspaceRequest.current=true;
    setListSheet(false);setOverviewId(undefined);setViewFolder(undefined);
    setOpen({key:uid()});navReplace('/ai');
  },[here,shown]);
  const canLeaveConversation = useRef<() => boolean>(() => true);
  // The Luna host stays mounted between customers. Start the next customer's work
  // in a fresh conversation before a new attachment can inherit the previous owner.
  useEffect(() => {
    let previous = chosenClient();
    return onActiveClient(() => {
      const next = chosenClient();
      if (next === previous) return;
      previous = next;
      setWalkAsk(null);
      if (!canLeaveConversation.current()) return;
      setOverviewId(undefined);
      const current = parseRoute(window.location.hash);
      const fullPage = shownRef.current && slotRef.current === 'page' && current.name === 'ai';
      // location can be one hashchange ahead of React. Never carry the old session across.
      const target = fullPage && current.query.size === 1
        ? incomingChat(current.query.get('c') ?? '', next, switchRef.current) : undefined;
      setViewFolder(target && folderIdOf(target));
      setOpen({ key: uid(), id: target?.id });
      if (!target && fullPage && (current.query.has('c') || current.query.has('folder'))) navReplace('/ai');
    });
  }, []);
  const panelLine = slot === 'panel' && pageScope?.kind === 'line' ? pageScope.wsId : '';
  const panelProject = slot === 'panel' && pageScope?.kind === 'project' ? pageScope.projectId : '';
  const start = useMemo((): { title: string; scope: ThreadScope } | undefined => {
    if (panelLine) { const l = lines.find(x => x.id === panelLine); return l ? { title: l.name, scope: { lineId: l.id } } : undefined; }
    if (panelProject) { const p = projects.find(x => x.id === panelProject); return p ? { title: p.name, scope: { projectId: p.id } } : undefined; }
    if (lineQ) { const l = lines.find(x => x.id === lineQ); return l ? { title: l.name, scope: { lineId: l.id } } : undefined; }
    if (projectQ) { const p = projects.find(x => x.id === projectQ); return p ? { title: p.name, scope: { projectId: p.id } } : undefined; }
    return undefined;
  }, [lineQ, projectQ, panelLine, panelProject, lines, projects]);

  if (!on) return <LunaPaused />;

  const pick = (id?: string) => {
    setOverviewId(undefined);
    const chat = id ? all?.find(s => s.id === id) : undefined;
    if (chat) setViewFolder(folderIdOf(chat));
    setOpen({ key: uid(), ...(id ? { id } : {}) });
    setListSheet(false);
    if (shownRef.current && slotRef.current === 'page') {
      const href = id ? `#/ai?c=${encodeURIComponent(id)}` : viewFolder && !chat ? `#/ai?folder=${encodeURIComponent(viewFolder)}` : '#/ai';
      try { history.replaceState(historyState(), '', href); } catch { /* the page still follows */ }
    }
  };
  const startNote = () => {
    setOverviewId(undefined);
    setOpen({ key: uid(), note: true });
    setListSheet(false);
    if (shownRef.current && slotRef.current === 'page') {
      const href = viewFolder ? `#/ai?folder=${encodeURIComponent(viewFolder)}` : '#/ai';
      try { history.replaceState(historyState(), '', href); } catch { /* the page still follows */ }
    }
  };
  /** Open a walk — a saved one, or a new note — and say it in voice. From any page: Luna comes to the front. */
  const goWalk = (to: { id?: string; walk: WalkStart; full?: boolean }) => {
    /* full screen (Conversation mode, the hall) stays full screen — asked for there, or with "in full screen": the hall opens the walk */
    const full = hall || !!to.full;
    if (full && !hall) {
      setWalkAsk(null);
      setPendingWalk({ ...(to.id ? { id: to.id } : {}), walk: to.walk });
      setLunaPanel('closed');
      nav(to.id ? `/ai/conversation?c=${encodeURIComponent(to.id)}` : '/ai/conversation');
      return;
    }
    setOverviewId(undefined);
    setWalkAsk(null);
    if (to.id) { const chat = all?.find(s => s.id === to.id); setViewFolder(chat ? folderIdOf(chat) : undefined); }
    setOpen({ key: uid(), ...(to.id ? { id: to.id } : { note: true }), walk: to.walk });
    setListSheet(false);
    const href = hall ? (to.id ? `/ai/conversation?c=${encodeURIComponent(to.id)}` : '/ai/conversation') : to.id ? `/ai?c=${encodeURIComponent(to.id)}` : '/ai';
    if (shownRef.current && (slotRef.current === 'page' || hall)) {
      try { history.replaceState(historyState(), '', '#' + href); } catch { /* the page still follows */ }
    } else { setLunaPanel('closed'); nav(href); }
  };
  const startWalk = (place?: string) => goWalk({ walk: place ? { place } : {} });
  /** Open a conversation from any page, Luna to the front (colleague/recall). */
  const goChat = (id: string) => {
    setOverviewId(undefined);
    const chat = all?.find(s => s.id === id);
    setViewFolder(chat ? folderIdOf(chat) : undefined);
    setOpen({ key: uid(), id });
    setListSheet(false);
    const href = `/ai?c=${encodeURIComponent(id)}`;
    if (shownRef.current && slotRef.current === 'page') {
      try { history.replaceState(historyState(), '', '#' + href); } catch { /* the page still follows */ }
    } else if (slotRef.current !== 'panel') { setLunaPanel('closed'); nav(href); }
  };
  const resumeWalk = (w: WalkRef) => goWalk({ id: w.id, walk: { resume: true, ...(w.place ? { place: w.place } : {}) } });
  /** The words, read in code: "Luna, go to notes, let's continue our walk in U3 divider". Null when they are not a walk command. */
  const onWalkWords = (said: string): WalkReply | null => {
    /* "… in full screen", "… in conversation mode": the same walk command, opened in the hall */
    const fullAsk = /[,\s]+(?:in |on |as )?(?:(?:the )?full ?screen|conversation mode)(?: mode)?[.!]?$/i.exec(said);
    const text = fullAsk ? said.slice(0, fullAsk.index) : said;
    const asked = walkAskRef.current;
    if (asked) {
      if (saysNo(text)) { setWalkAsk(null); return { says: 'Okay.', leaves: false }; }
      if (asked.kind === 'offer' && saysYes(text)) { startWalk(asked.place || undefined); return { says: 'Starting a walk.', leaves: true }; }
      if (asked.kind === 'choose') {
        const c = readWalkChoice(text, asked.walks.length);
        if (c === 'cancel') { setWalkAsk(null); return { says: 'Okay.', leaves: false }; }
        if (typeof c === 'number') {
          const selected = walkListRef.current.find(w => w.id === asked.walks[c].id);
          if (selected) { resumeWalk(selected); return { says: 'Opening it.', leaves: true }; }
          setWalkAsk(null);
          return { says: 'That walk is no longer in this view.', leaves: false };
        }
      }
    }
    /* WHAT WE WERE WORKING ON (10 December, colleague/recall): "go to notes, find what we were working on yesterday" — the newest walk or
       conversation of that day opened, a walk back in voice, with when, where and the last thing said */
    const recall = recallIntent(text);
    if (recall) {
      const now = Date.now();
      const hit = pickRecall(localChatsRef.current, recall, now);
      if (!hit) return { says: recallNone(recall, pickRecall(localChatsRef.current, { ...recall, day: { kind: 'last' } }, now + 86_400_000), now), leaves: false };
      const says = recallSays(hit, now);
      if (hit.walk) goWalk({ id: hit.id, walk: { resume: true, ...(hit.place ? { place: hit.place } : {}), recap: says } });
      else { setWalkAsk(null); goChat(hit.id); if (canSpeak()) speak(says); }
      return { says, leaves: true };
    }
    const intent = readWalkIntent(text);
    if (!intent) { if (asked) setWalkAsk(null); return null; }
    if (intent.kind === 'continue' && intent.note) {
      const last = localChatsRef.current.find(s => !s.deletedAt && !(s.facts as { archivedChat?: boolean }).archivedChat && isNote(factsOfConversation(s)) && turnsOfConversation(factsOfConversation(s)).length);
      if (!last) return { says: 'There is no saved note here yet.', leaves: false };
      goChat(last.id);
      return { says: 'Here is your last note.', leaves: true };
    }
    const plan = planWalk(intent, walkListRef.current);
    const full = !!fullAsk;
    switch (plan.kind) {
      case 'resume': goWalk({ id: plan.walk.id, walk: { resume: true, ...(plan.walk.place ? { place: plan.walk.place } : {}) }, full }); return { says: plan.says, leaves: true };
      case 'start': goWalk({ walk: plan.place ? { place: plan.place } : {}, full }); return { says: plan.says, leaves: true };
      case 'choose': setWalkAsk({ kind: 'choose', place: plan.place, walks: plan.walks }); return { says: plan.says, leaves: false };
      case 'offer': setWalkAsk({ kind: 'offer', place: plan.place }); return { says: plan.says, leaves: false };
      default:
        setWalkAsk(null);
        if (shownRef.current && slotRef.current === 'page') { if (deskWide()) setListOn(true); else setListSheet(true); }
        else { setLunaPanel('closed'); nav('/ai'); setListSheet(true); }
        return { says: plan.says, leaves: false };
    }
  };
  /** Leave the note on screen. The lines stay in Notes. The microphone is stopped by the note before this runs. */
  const leaveNote = () => {
    if (hall) { nav('/ai/walks'); return; }
    setOverviewId(undefined);
    setOpen({ key: uid() });
    if (deskWide() && slot === 'page') setListOn(true);
    else setListSheet(true);
    if (shownRef.current && slotRef.current === 'page') {
      const href = viewFolder ? `#/ai?folder=${encodeURIComponent(viewFolder)}` : '#/ai';
      try { history.replaceState(historyState(), '', href); } catch { /* the page still follows */ }
    }
  };
  const openFolder = (id?: string) => {
    const folder = folders?.find(f => f.id === id);
    if (folder && (folder.facts as LunaFolderFacts).faultlineProjectId === folder.id) void ensureProjectFolder(folder.id, customerOfFolder(folder));
    setOverviewId(undefined);
    setViewFolder(id);
    if (shownRef.current && slotRef.current === 'page') {
      const href = open.id
        ? `#/ai?c=${encodeURIComponent(open.id)}`
        : id ? `#/ai?folder=${encodeURIComponent(id)}` : '#/ai';
      try { history.replaceState(historyState(), '', href); } catch { /* the page still follows */ }
    }
  };
  const overview = folders?.find(f => f.id === overviewId && !f.deletedAt);
  const list = <LunaDrawer onWorkspace={()=>{
    if(!canLeaveConversation.current()){
      return 'Finish the current reply, recording or draft before changing workspace.';
    }
    setListSheet(false);
    if(slot!=='page'||!shown){nav('/ai?workspace=open');return;}
    workspaceRequest.current=true;
    setOverviewId(undefined);setViewFolder(undefined);
    setOpen({key:uid()});navReplace('/ai');
  }} onTools={() => { setListSheet(false); nav('/tools'); }} onReports={() => { setListSheet(false); nav('/ai/reports'); }} onDashboards={() => {setListSheet(false);nav(dashboardShelfHref(viewFolder));}} onOverview={folder => { if ((folder.facts as LunaFolderFacts).faultlineProjectId === folder.id) void ensureProjectFolder(folder.id, customerOfFolder(folder)); setListSheet(false); setOverviewId(folder.id); }} all={all} folders={folders} openId={open.id} viewFolder={viewFolder} newChatPending={newChatPending} onPick={pick} onNewNote={startNote} onStartWalk={() => startWalk()} onResumeWalk={resumeWalk} onArtifact={(cid, aid) => { const chat = all?.find(s => s.id === cid); pick(chat?.id); const q = new URLSearchParams(); if (chat) q.set('c', chat.id); else if (viewFolder) q.set('folder', viewFolder); q.set('work', 'artifact:' + aid); nav('/ai?' + q.toString()); }} onOpenFolder={openFolder} onGone={id => { if (id === open.id) pick(); }} />;
  const pageName = pageScope?.kind === 'line' ? lines.find(x => x.id === pageScope.wsId)?.name : pageScope?.kind === 'project' ? projects.find(x => x.id === pageScope.projectId)?.name : undefined;
  const pageWords = page ? describePage(page) : undefined;
  const screen = slot === 'panel' && page ? `${pageName ? `${pageName} — ` : ''}${pageWords ? `${pageWords}, ` : ''}the page at ${typeof window !== 'undefined' ? window.location.hash : ''}${pageScope?.kind === 'line' ? ` [line ${pageScope.wsId}]` : pageScope?.kind === 'project' ? ` [project ${pageScope.projectId}]` : ''}` : undefined;
  const full = () => { setLunaPanel('closed'); nav(open.id ? `/ai?c=${encodeURIComponent(open.id)}` : panelLine ? `/ai?line=${encodeURIComponent(panelLine)}` : panelProject ? `/ai?project=${encodeURIComponent(panelProject)}` : '/ai'); };
  if (hall) {
    const exitHall = () => nav(open.id ? `/ai?c=${encodeURIComponent(open.id)}` : '/ai');
    return (
      <LunaPlace.Provider value="page">
        <Conversation lines={lines} linesRead={linesRead} projects={projects} artifacts={artifacts} workspaceRequest={workspaceRequest} manualLineId={start?.scope.lineId} canLeave={canLeaveConversation} key={open.key} id={open.id} asNote={!open.id && !!open.note} start={open.id ? undefined : start} screen={screen} shown hall onHallExit={exitHall} walk={open.walk} walks={walkList} lastChat={lastChat} onResumeWalk={resumeWalk} onWalkWords={onWalkWords} onPartner={opening=>goWalk({walk:{opening}})} pageLineId={pageScope?.kind === 'line' ? pageScope.wsId : undefined} pageProjectId={pageScope?.kind === 'project' ? pageScope.projectId : undefined}
          onMade={id => {
            setOpen(o => ({ ...o, id }));
            if (shownRef.current) try { history.replaceState(historyState(), '', `#/ai/conversation?c=${encodeURIComponent(id)}`); } catch { /* visit */ }
          }}
          onList={() => { /* hall: thread in ConversationMode sheet */ }}
          onNew={() => pick()} onEndNote={leaveNote} />
      </LunaPlace.Provider>
    );
  }
  return (
    <LunaPlace.Provider value={slot}>
    <div className={'ai' + (slot === 'panel' ? ' is-panel' : '') + (listOn && slot === 'page' && !dashboardVisit ? ' is-list' : '')} data-ai data-ai-slot={slot} data-dashboard-visit={dashboardVisit || undefined}>
      <aside className="ai-list" aria-label="Notes and chats">{listSheet ? null : list}</aside>
      {overview && <main className="luna-project-home"><header><h1>{overview.name}</h1>
        <button className="btn" type="button" onClick={() => setOverviewId(undefined)}>Back to chat</button></header>
        <LunaProjectOverview key={overview.id} folder={overview} openTool={href => {
          const chat = all?.find(s => s.id === open.id && folderIdOf(s) === overview.id)
            ?? all?.find(s => folderIdOf(s) === overview.id && !(s.facts as { archivedChat?: boolean }).archivedChat);
          setViewFolder(overview.id);
          pick(chat?.id);
          openAsWork(href);
        }} /></main>}
      <div className={overview ? 'luna-project-chat-hidden' : 'luna-project-chat-content'}>
        <Conversation lines={lines} linesRead={linesRead} projects={projects} artifacts={artifacts} workspaceRequest={workspaceRequest} manualLineId={start?.scope.lineId} canLeave={canLeaveConversation} key={open.key} id={open.id} asNote={!open.id && !!open.note} walk={open.walk} walks={walkList} lastChat={lastChat} onResumeWalk={resumeWalk} onWalkWords={onWalkWords} onPartner={opening=>goWalk({walk:{opening}})} folderId={viewFolder} pageLineId={pageScope?.kind === 'line' ? pageScope.wsId : undefined} pageProjectId={pageScope?.kind === 'project' ? pageScope.projectId : undefined} start={open.id ? undefined : start} screen={screen} shown={shown && !overview} dock={slot === 'panel' ? { onFull: full, onClose: () => setLunaPanel('closed') } : undefined} onMade={id => {
        setOpen(o => ({ ...o, id }));
        /* the address is the conversation's only while it is the page on screen — never another page's address rewritten */
        const current = parseRoute(window.location.hash);
        if (shownRef.current && slotRef.current === 'page' && (current.name === 'ai' || (current.name === 'home' && current.query.get('present') !== '1'))) {
          try { history.replaceState(historyState(), '', `#/ai?c=${encodeURIComponent(id)}`); } catch { /* kept for this visit */ }
        }
      }} onList={showList} listOn={listOn && slot === 'page'} onNew={() => pick()} onEndNote={leaveNote} />
      </div>
      <Sheet open={listSheet} onClose={() => setListSheet(false)} title="Notes & chats" side={slot === 'page' ? 'left' : undefined}>{list}</Sheet>
      <Sheet open={!!walkAsk} onClose={() => setWalkAsk(null)} title={walkAsk?.kind === 'choose' ? 'Which walk?' : 'No walk there yet'}>
        {walkAsk?.kind === 'choose' ? (
          <div className="walk-home" data-walk-choose>{walkAsk.walks.map(w => <button key={w.id} type="button" className="btn" data-walk-choice={w.id} onClick={() => resumeWalk(w)}>{continueLabel(w)}</button>)}</div>
        ) : walkAsk ? (
          <div className="walk-home" data-walk-offer>
            <p className="sub">{walkAsk.place ? `I cannot find a walk at ${walkAsk.place}.` : 'There is no walk to continue yet.'}</p>
            <button type="button" className="btn btn-primary" data-walk-offer-start onClick={() => startWalk(walkAsk.place || undefined)}>{walkAsk.place ? `Start a walk at ${walkAsk.place}` : 'Start a walk'}</button>
            <button type="button" className="btn" onClick={() => setWalkAsk(null)}>Not now</button>
          </div>
        ) : null}
      </Sheet>
    </div>
    </LunaPlace.Provider>
  );
}

/** Where Luna is drawn — the page (#/ai) or the panel beside a page; a record's chip and the work follow it (W2). */
const LunaPlace = createContext<'page' | 'panel'>('page');

/** A record opened from the conversation: the page itself becomes the work and Luna stays — beside it on a desk, a bar at the foot on a
 *  phone (docs/LUNA-WORKSPACE.md W2). Never navigates her away. */
function openAsWork(href: string): void {
  setLunaPanel(deskWide() ? 'open' : 'min');
  nav(href);
}


/* ================================================================ one conversation */

type Said = { text: string; bad?: boolean } | null;

/** THE SLIM SETTINGS MENU IN THE ENV BAR (24 November — ChatGPT chrome). Luna’s page draws Settings · Everything · Recent work ·
 *  Turn AI Mode off into the frame’s top bar (ui/ContextBar’s slot) on desk and phone, so the conversation header never holds a
 *  catalogue of capabilities. Null in the panel beside a page, or when the page is parked. */
function useLunaBarSlot(on: boolean): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!on) { setEl(null); return; }
    let n = 0;
    let t = 0;
    const read = () => {
      const found = document.getElementById(LUNA_BAR_SLOT);
      setEl(found);
      if (!found && n++ < 20) t = window.setTimeout(read, 50);
    };
    read();
    return () => window.clearTimeout(t);
  }, [on]);
  return el;
}

function Conversation({ lines, linesRead, projects, artifacts, workspaceRequest, canLeave, id, start, manualLineId, onMade, onList, listOn = false, onNew, onEndNote, screen, dock, shown = true, hall, onHallExit, folderId, pageLineId, pageProjectId, asNote, walk, walks = [], lastChat, onResumeWalk, onPartner, onWalkWords }: {
  // Both entry points already subscribe to these live lists in the parent.
  lines: LocationWorkspace[];
  linesRead: boolean;
  projects: Project[];
  artifacts: StandingArtifact[];
  workspaceRequest?: {current:boolean};
  id?: string; start?: { title: string; scope: ThreadScope }; onMade: (id: string) => void; onList: (busy: boolean) => void; onNew: () => void;
  canLeave: { current: () => boolean };
  /** Stop the note and show Notes. The lines already kept stay there. */
  onEndNote?: () => void;
  /** The next new chat is a note: lines stay until Luna is addressed. */
  asNote?: boolean;
  /** Opened as a walk: Luna speaks first and the microphone opens (resume a saved one, or begin and ask where). */
  walk?: WalkStart;
  /** The walks in the customer in hand, newest first. */
  walks?: WalkRef[];
  /** The conversation a new, empty chat offers to carry on. */
  lastChat?: LastChat;
  onResumeWalk?: (w: WalkRef) => void;
  /** The words, if they are a walk command, handled — and what to say. Null when they are not. */
  onPartner?: (opening:NonNullable<WalkStart["opening"]>)=>void;
  onWalkWords?: (text: string) => WalkReply | null;
  /** A Luna work folder this new chat is started in — never a Faultline 6M/PDCA project. */
  folderId?: string;
  /** The conversations shown beside it at a desk (F2) — the button says so. */
  listOn?: boolean;
  /** Beside a page: what is on the screen beside the conversation, said to Luna with each turn. */
  screen?: string;
  /** Drawn as the panel beside a page: its way to full screen and to close. */
  dock?: { onFull: () => void; onClose: () => void };
  /** On screen now (a page or a panel), else parked while the person works elsewhere. */
  shown?: boolean;
  /** Conversation mode — Luna Hall: voice-first full viewport (docs/LUNA-ROOM.md §5 C1). */
  hall?: boolean;
  onHallExit?: () => void;
  /** The page beside Luna, when the person says “this line” or “this project” and names neither. */
  manualLineId?: string;
  pageLineId?: string;
  pageProjectId?: string;
}) {
  const screenRef = useRef(screen); screenRef.current = screen;
  const barSlot = useLunaBarSlot(!dock && shown);
  const { session } = useSession();
  const email = session?.user.email ?? undefined;
  const chosenName = accountName(session?.user.user_metadata?.preferred_name);
  const me = chosenName || displayName(email) || undefined;
  const [places,setPlaces]=useState<LocationWorkspace[]>([]);
  useEffect(()=>{let live=true,epoch=0;const load=()=>{const n=++epoch;void displayWorkspaces().then(ws=>{if(live&&n===epoch)setPlaces(ws);});};load();const off=onDataChange(load);return()=>{live=false;off();};},[]);
  const [study, setStudy] = useState<ToolStudy | null | undefined>(id ? undefined : null);
  const sid = useRef<string | undefined>(id);
  const reads = useRef({ requested: 0, applied: 0 });
  const reload = useCallback(async () => {
    const target = sid.current;
    if (!target) return;
    const request = ++reads.current.requested;
    const record = await getStudy(target);
    if (target === sid.current && request > reads.current.applied) {
      reads.current.applied = request;
      setStudy(record ?? null);
    }
    return record;
  }, []);
  useEffect(() => { void reload(); return onDataChange(() => void reload()); }, [reload]);

  const facts = study ? factsOfConversation(study) : undefined;
  const takingDown = isNote(facts) || (!study && !!asNote);
  const takingDownRef = useRef(false);
  /** After Start walk with no place: the next short line is where they are. */
  const askPlace = useRef(false);
  const walkStarted = useRef(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  takingDownRef.current = takingDown;
  const storedWalk = (facts as { liveWalk?: WalkVoiceMode } | undefined)?.liveWalk;
  const [walkMode, setWalkMode] = useState<WalkVoiceMode>('replying');
  const walkModeRef = useRef<WalkVoiceMode>('replying');
  useEffect(() => {
    const next: WalkVoiceMode = storedWalk === 'paused' || storedWalk === 'listening' ? storedWalk : 'replying';
    walkModeRef.current = next;
    setWalkMode(next);
  }, [study?.id, storedWalk]);
  const openingChat = useRef(id);
  const [returningRoom, setReturningRoom] = useState<string[]>([]);
  useEffect(() => {
    if (!study || study.id !== openingChat.current) return;
    openingChat.current = undefined;
    const saved = factsOfConversation(study);
    setReturningRoom(saved.room?.length ? saved.room : saved.previousMeetingRoom ?? []);
  }, [study]);
  const checkIn = attendanceQuestion(returningRoom);
  const turns = useMemo(() => {
    if (!facts) return [];
    const books = (facts as { workbooks?: ColleagueWorkbook[] }).workbooks ?? [];
    return turnsOfConversation(facts).map(t => {
      const text = legacyWorkbookReceipt(t, books);
      return text ? { ...t, text, workbookReceipt: true } : clearCalendarQuestion(t);
    });
  }, [facts]);
  const requests = useMemo(() => requestByReply(turns), [turns]);
  const threads: Thread[] = useMemo(() => facts?.threads ?? (start ? [{ id: 'start', title: start.title, status: 'current', scope: start.scope, notes: [], refs: [], at: 0 }] : []), [facts, start]);
  const actions = useMemo(() => facts?.actions ?? [], [facts]);
  const cur = currentThread(threads);
  const requestedThread=useRoute().query.get('thread')??'';
  const resumedThread=useRef('');
  useEffect(()=>{if(!requestedThread){resumedThread.current='';return;}const key=`${study?.id}:${requestedThread}`;if(!study?.id||resumedThread.current===key||!threads.some(t=>t.id===requestedThread))return;resumedThread.current=key;void resumeLunaSubject(study.id,requestedThread);},[requestedThread,study?.id,threads]);
  const parked = parkedThreads(threads);
  const sources = useMemo(() => sourcesOf(turns, actions), [turns, actions]);
  const labels = useMemo(() => photoLabels(turns), [turns]);
  /* a project the conversation is on: the person's level there, as the screens know it — a client writes nothing */
  const projectHere = cur?.scope.projectId ?? '';
  const access = useAccess(projectHere);
  /* when the person's newest words were heard — a live measurement stamps its event then (docs/AI-OPERATING.md §4) */
  const saidAt = useRef<number | undefined>(undefined);
  /* THE WORK PANE (lib/pane): the real page the conversation is working on, beside it */
  const [work, setWork] = useState<WorkRef | null>(null);
  const drilled = useRef<{ artifact: string; result: string; measure: number }>();
  const [workOpen, setWorkOpen] = useState(false);
  const returnedChart = useRef<{ cid?: string; work: WorkRef }>();
  const [workSays, setWorkSays] = useState('');
  const [chosen, setChosen] = useState<boolean | null>(() => { try { const v = localStorage.getItem('fl-ai-wide'); return v === null ? null : v !== '0'; } catch { return null; } });
  const [recentSheet, setRecentSheet] = useState(false);
  const panelRef = useRef(!!dock); panelRef.current = !!dock;
  /* beside a page on a desk, the page itself is the work — never a framed copy (W2); on #/ai and on a phone, the work pane as before */
  /* WHILE SHE WORKS A JOB ON A PHONE, HER PLAN STAYS IN VIEW (21 November, docs/LUNA-AGENT.md G1): what she makes part-way — a chart, a
     result — used to open over the conversation there, covering the list the person is watching tick. It is kept ready instead (the
     header's button shows it) and the conversation stays; at a desk, where there is room beside, it opens as it always did. What the
     person asks to see, and what is made outside a job, opens as before. */
  const jobWorking = useRef(false);
  jobWorking.current = jobOpen(cur?.job);
  const showWork = useCallback((r: WorkRef | undefined, o?: { /** made by a step of hers, not asked for by the person */ made?: boolean; says?: string }) => {
    if (!r) return;
    // The audience is watching the live report. Background outputs update it in place.
    if (o?.made && parseRoute(window.location.hash).name === 'aiPresent') return;
    /* a page of the app is the app’s own page in the main view — never a framed overlay over Luna (24 November) */
    if (r.kind === 'page' && r.href) { openAsWork(r.href); return; }
    if (!hall && panelRef.current && deskWide()) {
      if (r.href) { nav(r.href); return; }
      if (sid.current && (r.kind === 'chart' || r.kind === 'result' || r.kind === 'convreport' || r.kind === 'artifact' || r.kind === 'visuals')) {
        nav('/ai?c=' + encodeURIComponent(sid.current) + '&work=' + encodeURIComponent(r.kind + ':' + r.id));
        return;
      }
    }
    setWork(r);
    if (o?.says) setWorkSays(o.says);
    if (deskWide()) setChosen(false);
    if (hall || !(o?.made && !deskWide() && (jobWorking.current || (voiceOn.current && (r.kind === 'convreport' || r.kind === 'study')) || r.kind === 'visuals' || r.kind === 'artifact'))) setWorkOpen(true);
    else setWorkOpen(false);
    if (hall && r.kind === 'artifact') {
      try {
        const q = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
        if (sid.current) q.set('c', sid.current);
        q.set('work', 'artifact:' + r.id);
        history.replaceState(historyState(), '', `#/ai/conversation?${q.toString()}`);
      } catch { /* visit */ }
    }
  }, [setChosen, hall]);
  /* THE ENVIRONMENT: a page of the app is the app’s own page (openAsWork — W2, Luna stays beside). Everything destinations navigate
     themselves and close her panel, so they are never a framed copy over her. The work pane is for a result, a chart, a report. */
  const actionOutput=useRoute().query.get('work');
  const actionStudyId=study?.id;
  useEffect(()=>{
    if(!actionOutput)return;
    const [kind,...parts]=actionOutput.split(':');
    if(kind==='artifact'){ showWork({kind,id:parts.join(':'),label:'Saved output',href:''}); return; }
    if(!actionStudyId)return;
    if(kind==='chart' || kind==='convreport' || kind==='result' || kind==='visuals')showWork({kind,id:parts.join(':'),label:'Saved output',href:''});
  },[actionOutput,actionStudyId,showWork]);
  const shownNow = useRef(shown); shownNow.current = shown;
  // A note can finish saving after the sidebar has opened another conversation.
  const editorMounted = useRef(false);
  useLayoutEffect(() => {
    editorMounted.current = true;
    return () => { editorMounted.current = false; };
  }, []);
  useEffect(() => onShowInEnvironment(w => { if (shownNow.current && !panelRef.current) showWork({ kind: 'page', id: w.href, label: w.label, href: w.href }); }), [showWork]);
  const ctx = useCallback((): CapCtx => ({
    now: Date.now(), ...(saidAt.current ? { saidAt: saidAt.current } : {}), ...(email ? { email } : {}), ...(me ? { me } : {}), ...(sid.current ? { conversationId: sid.current } : {}),
    ...(session?.user.id ? { userId: session.user.id } : {}), ...(projectHere ? { level: access.level, levelProjectId: projectHere } : {}),
  }), [email, me, session?.user.id, projectHere, access.level]);

  const nameOf = useCallback((kind:'line'|'project'|'problem'|'story',x:string)=>{
    if(kind==='line'){const w=places.find(w=>w.id===x);return w?workLocation(w).label:lines.find(l=>l.id===x)?.name;}
    return kind==='project'?projects.find(p=>p.id===x)?.name:undefined;
  },[lines,projects,places]);

  /* ---- the record: made on the first Send ---- */
  const making = useRef<Promise<string> | null>(null);
  const ensure = (): Promise<string> => {
    if (sid.current) return Promise.resolve(sid.current);
    making.current ??= make();
    return making.current;
  };
  const make = async (openingTurns?: (s: ToolStudy) => ColleagueTurn[]): Promise<string> => {
    const t = Date.now();
    const ac = await activeClientNow();
    let client = ac.client;
    if (folderId) {
      const folder = await getStudy(folderId);
      if (folder && isLunaFolder(folder)) client = customerOfFolder(folder);
    }
    const s = newConversation({
      id: uid(), at: t, name: `AI Mode — ${niceDay(todayISO())}`,
      ...(session?.user.id ? { ownerId: session.user.id } : {}),
      ...(start ? { thread: { id: uid(), ...start } } : {}),
      ...(folderId ? { folderId } : {}),
      ...(client ? { client } : {}),
      ...(asNote ? { note: true, startedWalk: !!walk } : {}),
    });
    if(walk?.opening){
      const {words,voice}=walk.opening;
      const opening:ColleagueTurn=voice&&!walk.opening.tapped?{kind:'said',heard:words,id:uid(),at:t}:{kind:'typed',text:words,id:uid(),at:t};
      const quiet=readWalkCue(words).kind==='listen';
      s.facts={...s.facts,liveWalk:quiet?'listening':'replying',turns:[opening,{kind:'reply',text:quiet?'Listening.':walkIntro,byCode:true,id:uid(),at:t+1}]} as ToolStudy['facts'];
    }
    if (openingTurns && !walk) s.facts = { ...s.facts, turns: openingTurns(s) } as ToolStudy['facts'];
    await putStudy(s);
    sid.current = s.id;
    setStudy(s);
    if (editorMounted.current) onMade(s.id);
    return s.id;
  };

  /* ---- THE VOICE CONVERSATION (9 November, docs/VOICE.md): this conversation, spoken — one engine, its states moved by real events ---- */
  const [voice, setVoice] = useState(false);
  const voiceOn = useRef(false);
  voiceOn.current = voice;
  const [vState, vMove] = useReducer(voiceStep, 'ended');
  const [vPrefs, setVPrefs] = useVoicePrefs();
  const vPrefsRef = useRef(vPrefs);
  vPrefsRef.current = vPrefs;
  const route = useAudioRoute();
  const routeRef = useRef(route);
  routeRef.current = route;
  const protectSpeaker = () => /Android/i.test(navigator.userAgent)
    && !(vPrefsRef.current.talkOver === 'headset' && routeRef.current.headset);
  const [heardTick, setHeardTick] = useState(0);
  const [vNote, setVNote] = useState('');
  const [saying, setSaying] = useState('');
  /** Conversation mode glass — keeps the last reply on screen after speak ends, until the next question. */
  const [hallGlass, setHallGlass] = useState('');
  const [libraryClip, setLibraryClip] = useState<KeptMedia | null>(null);
  /* the microphone waiting to open again after Luna stops (reopen) — cancelled by anything the person does first */
  const reopenTimer = useRef<number | null>(null);
  /* her own words heard back lately — so their end, finished by the recogniser a moment after, is known as hers too */
  const [roomDemo, setRoomDemo] = useState<RoomDemo | null>(null);
  const demoPlaying = useRef(false);
  demoPlaying.current = !!roomDemo?.playing;
  const demoAdvance = useRef<number | undefined>(undefined);
  const clearDemoAdvance = () => { window.clearTimeout(demoAdvance.current); demoAdvance.current=undefined; };
  useEffect(() => () => window.clearTimeout(demoAdvance.current), []);
  const activeDemoRequest = useRef<AbortController | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  useEffect(() => () => activeDemoRequest.current?.abort(), []);
  const demoListening = useRef(false);
  demoListening.current = !!roomDemo && vState === 'listening';
  const echoSeen = useRef<{ text: string; at: number } | null>(null);
  const cancelReopen = () => { if (reopenTimer.current !== null) { window.clearTimeout(reopenTimer.current); reopenTimer.current = null; } };
  const lastHeard = useRef(0);
  const turnTimer = useRef<number | null>(null);
  const clearTurn = () => { if (turnTimer.current !== null) { window.clearTimeout(turnTimer.current); turnTimer.current = null; } };
  const endTurnRef = useRef<() => void>(() => undefined);
  /* THE PAUSE THAT ENDS A SPOKEN TURN, looked at: ended when it has been long enough, else looked at again (colleague/speech
     turnEnd). Held here, not inside the hearing, so it can be looked at again when Luna has FINISHED an answer: a turn cannot end
     while she works, and words said meanwhile used to sit unsent until the person spoke again (22 November). */
  const lookTurn = useRef<(heard?: Parameters<typeof turnEnd>[0]) => void>(() => undefined);
  /* INTERRUPTED — the person stopped her voice part-way through this answer: nothing more of THIS answer is said. Until 22 November
     only the piece being said was cut; the pieces still to come — the next round's words, the rest handed over when the answer was
     finished — were said after the interruption (the voice story's own check, made frequent once an answer's ending took longer). */
  const speechCut = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const takeFloor = useRef(() => {});
  const cutSpeech = () => { clearDemoAdvance(); speechCut.current = true; stopSpeaking(); };

  /* ---- THE BOX: typed into, or talked into (Line Talk's hearing) ---- */
  const [typing, setTyping] = useState('');
  const typingRef = useRef('');
  const spoken = useRef(false);
  const typedQuestion = useRef(false);
  const draftRevision = useRef(0);
  const photoQuestion = useRef<ReturnType<typeof photoDraft>>();
  const tabQuestion = useRef<ReturnType<typeof followupDraft>>();
  const [resumeText, offerText] = useState('');
  const setBox = (text: string, typed = false) => {
    if (tabQuestion.current && (typed || (!text && typedQuestion.current))) {
      keepQuestion(tabQuestion.current, text);
      offerText('');
    }
    if (typed) draftRevision.current++;
    if (typed || (!text && typedQuestion.current)) handoff.write(text);
    typedQuestion.current = typed && !!text.trim();
    typingRef.current = text;
    if (!text.trim()) spoken.current = false;
    if (photoQuestion.current && (typed || !text.trim())) keepQuestion(photoQuestion.current, text);
    setTyping(text);
  };
  // Photo writes and the first chat id arrive asynchronously. Use the most
  // recent typed text, never an interim recognition, suggestion or model reply.
  const viewer = session?.user.id;
  const customer = study ? customerOfChat(study, id => lines.find(l => l.id === id)?.clientName ?? '') : '';
  const lastTurn = turns[turns.length - 1];
  const folder = (study && folderIdOf(study)) || '';
  // On reload a line can supply the customer after the chat itself arrives.
  // Do not accept or restore a draft under a temporary unassigned identity.
  const loadingScope = (!!id && study === undefined) || (!!cur?.scope.lineId && !linesRead);
  const canResume = !loadingScope && viewer && study && lastTurn && !lastTurn.struck &&
    photoDraft(viewer, study, customer, folder, cur?.id || '', lastTurn);
  useLayoutEffect(() => {
    const before = tabQuestion.current;
    const next = !takingDown && !storedWalk ? followupDraft(canResume || undefined, customer, lastTurn) : undefined;
    if (before?.key === next?.key && before?.scope === next?.scope && before?.reply === next?.reply) return;
    tabQuestion.current = next;
    if (before) {
      keepQuestion(before, '');
      // A reply may arrive while the next question is already being typed.
      // Never carry that typing into another conversation or scope.
      if (typedQuestion.current && (!canResume || before.key !== canResume.key + '.followup' || before.scope !== canResume.scope)) {
        typedQuestion.current = false;
        typingRef.current = '';
        setTyping('');
      }
    }
    if (next && typedQuestion.current) keepQuestion(next, typingRef.current);
    offerText(next && !typingRef.current ? recoverQuestion(next) : '');
  }, [canResume, customer, lastTurn, storedWalk, takingDown]);
  const handoff = useChatHandoff(canResume ? viewer : '', customer, canResume ? study.id + ':' + lastTurn.id : '',
    JSON.stringify([folder,cur?.id || '',lastTurn?.id]));
  useLayoutEffect(() => {
    const next = loadingScope ? undefined : photoDraft(viewer, study, customer, (study && folderIdOf(study)) || '', cur?.id || '', turns[turns.length - 1]);
    const before = photoQuestion.current;
    if (before?.key === next?.key && before?.scope === next?.scope && before?.photo === next?.photo) return;
    photoQuestion.current = next?.photo ? next : undefined;
    if (before) {
      keepQuestion(before, '');
      // A new turn can end the photo draft without clearing unrelated typing.
      // A change of account, customer or subject must release the old text.
      if (typedQuestion.current && (!next || before.key !== next.key || before.scope !== next.scope)) {
        typedQuestion.current = false;
        typingRef.current = '';
        setTyping('');
      }
    }
    if (!next?.photo) return;
    if (typedQuestion.current) keepQuestion(next, typingRef.current);
    else if (!typingRef.current) {
      const saved = recoverQuestion(next);
      if (saved) {
        typedQuestion.current = true;
        typingRef.current = saved;
        setTyping(saved);
      }
    }
  }, [loadingScope, viewer, study, customer, cur?.id, turns]);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { try { sessionStorage.removeItem('faultline.ai-compose-open'); } catch { /* fine */ } }, []);
  const [said, setSaid] = useState<Said>(null);
  const ear = useRef<Ear | null>(null);
  const playbackEar = useRef<Ear | null>(null);
  const [listening, setListening] = useState(false);
  /** The note's room control is on. Phrases land in the note. The sound is not kept. */
  const roomDown = useRef(false);
  const beginRoomRef = useRef<() => void>(() => undefined);
  const stopRoomRef = useRef<() => Promise<void>>(async () => undefined);
  /** A walk phrase already in the note. True when the model must not be asked. */
  const finishWalkRef = useRef<(cid: string, text: string) => Promise<boolean>>(async () => false);
  const pressWalkRef = useRef<(text: string, listenAfter: boolean) => Promise<void>>(async () => undefined);
  const [roomOn, setRoomOn] = useState(false);
  const [hearing, setHearing] = useState('');
  const [where, setWhere] = useState('');
  /** A kept line that was only a place. Yes sets it. Not now leaves the words. */
  const [placeAsk, setPlaceAsk] = useState<string | null>(null);
  const base = useRef('');
  const quiet = useRef<number | null>(null);
  const stopQuiet = () => { if (quiet.current !== null) { window.clearTimeout(quiet.current); quiet.current = null; } };
  lookTurn.current = heard => {
    turnTimer.current = null;
    const now = ear.current?.now() ?? heard;
    if (!now) return;
    const gone = Date.now() - lastHeard.current;
    if (turnEnd(now, gone, vPrefsRef.current.pause) === 'end') endTurnRef.current();
    else turnTimer.current = window.setTimeout(() => lookTurn.current(heard), turnWait(now, gone, vPrefsRef.current.pause));
  };
  const stopListening = async (): Promise<string> => {
    cancelReopen();
    const e = ear.current;
    if (!e) return typingRef.current;
    ear.current = null; setListening(false); stopQuiet();
    if (voiceRef.current.soundOn) earcon('stop');
    if (playbackEar.current === e) {
      playbackEar.current = null;
      e.abort();
      return typingRef.current;
    }
    const draft=typingRef.current;
    const prefix=base.current;
    const c = await e.stop();
    const text = joinWords(prefix, c.words);
    // Voice teardown can finish after the first keystroke back in chat.
    if(typingRef.current===draft&&!ear.current)setBox(text);
    return text;
  };
  const onTrouble = useRef<(t: Trouble, e: Ear) => void>(() => undefined);
  onTrouble.current = (t, e) => {
    if (ear.current !== e) return;
    /* no signal is waited out by the ear (it keeps trying); a refusal, a busy microphone or no recognition stops it */
    if (voiceOn.current) { vMove({ type: 'trouble', fatal: t !== 'network' }); setVNote(troubleSaid(t)); if (t === 'network') return; }
    void stopListening(); setSaid({ text: troubleSaid(t), bad: t !== 'network' });
  };
  const startListening = (o: { keepSpeaking?: boolean; room?: boolean } = {}) => {
    cancelReopen();
    if (!o.keepSpeaking) stopSpeaking();
    if (ear.current) { if (!o.keepSpeaking && voiceOn.current) vMove({ type: 'ready' }); return; }
    setSaid(null);
    const Rec = recognitionOf(window);
    if (!Rec) {
      setSaid({ text: troubleSaid('unsupported') });
      if (o.room) { roomDown.current = false; setRoomOn(false); }
      if (voiceOn.current) { vMove({ type: 'trouble', fatal: true }); setVNote(troubleSaid('unsupported')); } else box.current?.focus();
      return;
    }
    base.current = o.room ? '' : typingRef.current.trim();
    const e: Ear = new Ear(Rec, {
      onWords: h => {
        const heardWords = joinWords(h.final, h.interim);
        // Android Web Speech does not identify the speaker. While the loudspeaker
        // owns the floor, this session can interrupt playback but cannot create a turn.
        if (playbackEar.current === e) {
          e.discardPlayback();
          if (ear.current === e && voiceRef.current.talkOn && listenWhileSpeaking(vPrefsRef.current, routeRef.current)
            && voiceCommand(heardWords) === 'stop' && !isEcho(heardWords, saidLately())) {
            clearTurn();
            stopQuiet();
            cutSpeech();
            takeFloor.current();
            if (voiceOn.current) vMove({ type: 'stop-command' });
          }
          return;
        }
        const windowOpen = inEchoWindow();
        const recentEcho = echoSeen.current;
        const lateEcho = recentEcho && Date.now() - recentEcho.at < ECHO_LATE_MS && isEcho(heardWords, recentEcho.text);
        const audienceChoice = demoListening.current && !isSpeaking() && demoVoiceChoice(heardWords);
        const playback = windowOpen ? saidLately() : '';
        const playbackEcho = windowOpen && (isSpeaking() ? isEcho(heardWords, playback)
          : !audienceChoice && isEchoTail(heardWords, playback));
        if (lateEcho || playbackEcho) {
          if (ear.current === e) echoSeen.current = h.interim.trim() ? { text: heardWords, at: Date.now() } : null;
          e.discardPlayback();
          return;
        }
        if (ear.current !== e) return;
        echoSeen.current = null;
        /* A walk stop or listen cuts her voice at once. The words still end the turn, so “stop the line” is kept. */
        const walkCueNow = takingDownRef.current ? readWalkCue(heardWords).kind : 'none';
        if (walkCueNow === 'stop' || walkCueNow === 'listen') {
          cutSpeech();
          if (walkCueNow === 'stop') takeFloor.current();
        } else if (voiceRef.current.talkOn && voiceCommand(heardWords) === 'stop') {
          // Silence playback on an interim command. Consume only the final, so “stop the line” can still be a question.
          clearTurn(); stopQuiet(); cutSpeech();
          if (!h.interim.trim()) {
            e.cut(); base.current = ''; setBox('');
            takeFloor.current();
            if (voiceOn.current) vMove({ type: 'stop-command' });
          }
          return;
        }
        clearDemoAdvance();
        stopQuiet();
        if (voiceOn.current) {
          if (isSpeaking() && shouldBargeIn(true, h)) { cutSpeech(); vMove({ type: 'interrupt' }); }
          if (speechCut.current && heardWords.trim()) takeFloor.current();
          vMove({ type: 'recovered' });
          vMove({ type: 'heard', words: joinWords(h.final, h.interim) });
          setHeardTick(n => n + 1);
          lastHeard.current = Date.now();
          /* a pause or the end of what was said — looked at again once the pause could be long enough (colleague/speech turnEnd) */
          clearTurn();
          turnTimer.current = window.setTimeout(() => lookTurn.current(h), turnWait(h, 0, vPrefsRef.current.pause));
        }
        /* BARGE-IN — words heard while a reply is spoken stop the reply at once */
        if (roomDown.current) {
          if (ear.current !== e) return;
          setHearing(joinWords(h.final, h.interim));
          clearTurn();
          lastHeard.current = Date.now();
          turnTimer.current = window.setTimeout(() => lookTurn.current(h), turnWait(h, 0, vPrefsRef.current.pause));
          return;
        }
        if (shouldBargeIn(isSpeaking(), h)) stopSpeaking();
        /* SAID YES — a card waiting is answered only by a whole phrase of the strict list, its words finished */
        const card = hearFor.current;
        if (card && waits.current.has(card) && !h.interim.trim()) {
          const m = cardAnswer(h.final, card === draftCard.current && !isSpeaking());
          if (m) {
            hearFor.current = null;
            ear.current = null; e.abort(); setListening(false);
            if (voiceRef.current.soundOn) earcon('stop');
            setBox(base.current);
            setSaid(null);
            answerCard(card, m.answer === 'yes', m.said);
            return;
          }
          if (h.final.trim()) {
            clearTurn(); e.cut(); setBox(base.current);
            setSaid({ text: `Heard “${h.final.trim()}” — to answer the card say “yes, do it”, “yes, send it” or “not now”, or tap Do it or Not now.` });
            return;
          }
        }
        spoken.current = true;
        setBox(joinWords(base.current, h.final, h.interim));
      },
      onTrouble: t => onTrouble.current(t, e),
    }, 'en-GB', /Android/i.test(navigator.userAgent), () => document.visibilityState === 'hidden');
    e.local = vPrefsRef.current.onDevice;
    ear.current = e;
    if (o.keepSpeaking && protectSpeaker()) playbackEar.current = e;
    if (!o.keepSpeaking && voiceRef.current.soundOn) earcon('start');
    setListening(true);
    e.start();
    if (!o.keepSpeaking && voiceOn.current) vMove({ type: 'ready' });
    stopQuiet();
    quiet.current = window.setTimeout(() => { quiet.current = null; if (ear.current === e) setSaid({ text: NOTHING_HEARD }); }, QUIET_MS);
  };
  const startRef = useRef(startListening);
  startRef.current = startListening;
  const floorKit = useRef<{ k: ScreenKeeper | null; b: HeadsetButton | null }>({ k: null, b: null });
  const pauseVoiceHardware = useRef(() => undefined);
  pauseVoiceHardware.current = () => {
    cancelReopen();
    clearTurn();
    cutSpeech();
    if (roomDown.current) { roomDown.current = false; setRoomOn(false); setHearing(''); }
    void stopListening();
    floorKit.current.k?.suspend();
    floorKit.current.b?.suspend();
    if (voiceOn.current) { vMove({ type: 'mute' }); setVNote('Luna went out of sight. Tap Talk to resume.'); }
  };
  useEffect(() => {
    const seen = () => {
      if (document.visibilityState === 'hidden') {
        const wasListening = !!ear.current;
        pauseVoiceHardware.current();
        if (wasListening) setSaid({ text: 'Listening paused. Use the microphone to resume.' });
        return;
      }
      if (document.visibilityState !== 'visible') return;
      if (!(voiceRef.current.talkOn || voiceOn.current)) return;
      void floorKit.current.k?.resume();
      void floorKit.current.b?.resume();
    };
    const leave = () => pauseVoiceHardware.current();
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('pagehide', leave);
    window.addEventListener('beforeunload', leave);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('beforeunload', leave);
    };
  }, []);
  useEffect(() => () => { pauseVoiceHardware.current(); ear.current?.abort(); ear.current = null; stopSpeaking(); stopQuiet(); floorKit.current.k?.letGo(); floorKit.current.b?.letGo(); }, []);
  /* first words start at once on a phone PWA — Chrome Android pauses speechSynthesis after a quiet spell (docs/VOICE.md) */
  useEffect(() => { warmVoice(); }, []);

  /* ---- out loud ---- */
  const [speakOn, setSpeakOn] = useDeviceFlag(SPEAK_KEY, false);
  const [talkOn, setTalkOn] = useDeviceFlag(CONVERSATION_KEY, false);
  const [soundOn, setSoundOn] = useDeviceFlag(EARCON_KEY, true);
  const voiceRef = useRef({ speakOn, talkOn, soundOn });
  /* the voice conversation is Conversation with Speak replies — the same paths, on while its screen is open */
  voiceRef.current = { speakOn: speakOn || voice, talkOn: talkOn || voice, soundOn };
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => onSpeaking(on => {
    setSpeaking(on);
    if (!on && playbackEar.current) {
      const outgoing = playbackEar.current;
      playbackEar.current = null;
      if (ear.current === outgoing) outgoing.finishPlayback(REOPEN_AFTER_MS);
    }
    if (on) {
      cancelReopen();
      // A paired device alone does not prove that playback uses its earpiece.
      if (protectSpeaker()) playbackEar.current = ear.current;
    }
    if (!on || !voiceRef.current.talkOn || !shown || document.visibilityState !== 'visible') return;
    if (voiceOn.current) vMove({ type: 'speak-start' });
    /* Keep listening on the selected audio route during conversation playback. */
    if (listenWhileSpeaking(vPrefsRef.current, routeRef.current) && !ear.current) startRef.current({ keepSpeaking: true });
  }), [shown]);
  /** After something is said: the microphone again, if it was said to the end and Conversation is on. */
  const reopen = (finished: boolean, then?: () => void) => {
    /* a moment after she stops — the phone's speaker still ringing, its end said a little early — so the first thing the
       microphone hears is not the last of her own words; `then` (the voice screen's "listening") only when it does open, and
       a mute, a tap or a new reply in the meantime cancels it */
    cancelReopen();
    reopenTimer.current = window.setTimeout(() => {
      reopenTimer.current = null;
      if (isSpeaking()) return;
      then?.();
      if (reopenAfterSpeech({ finished, talkOn: voiceRef.current.talkOn, visible: document.visibilityState === 'visible', listening: !!ear.current })) startRef.current();
    }, REOPEN_AFTER_MS);
  };

  /* ---- ON THE FLOOR (colleague/floor): while Conversation is on, the screen kept on and the headset's button taken ---- */
  const [keep, setKeep] = useState<KeepState>('off');
  const [button, setButton] = useState<ButtonState>('off');
  const pressRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!talkOn && !voice) {
      floorKit.current.k?.letGo();
      floorKit.current.b?.letGo();
      floorKit.current = { k: null, b: null };
      return;
    }
    const env = realEnv();
    const k = new ScreenKeeper(env, setKeep);
    const b = new HeadsetButton(env, () => pressRef.current(), setButton);
    floorKit.current = { k, b };
    if (document.visibilityState === 'visible') {
      void k.hold();
      void b.take();
    }
    /* a phone that wanted a touch before the silent sound may play: the next touch wakes the button */
    const wake = () => { if (b.now === 'needs-tap') void b.wake(); };
    document.addEventListener('pointerdown', wake);
    return () => { document.removeEventListener('pointerdown', wake); k.letGo(); b.letGo(); floorKit.current = { k: null, b: null }; };
  }, [talkOn, voice]);
  const liveRoute = useRoute();
  const onEnvPage = isEnvRoute(liveRoute, aiModeOn());
  useEffect(() => {
    if (!shown) pauseVoiceHardware.current();
    else if (shown && document.visibilityState === 'visible' && (talkOn || voice)) {
      void floorKit.current.k?.resume();
      void floorKit.current.b?.resume();
    }
  }, [shown, talkOn, voice]);
  /* A walk keeps the screen awake. Where the phone refuses, the walk still runs. */
  useEffect(() => {
    if (!takingDown) return undefined;
    const k = new ScreenKeeper(realEnv(), () => undefined);
    void k.hold();
    return () => { k.letGo(); };
  }, [takingDown]);
  useEffect(() => {
    if (!onEnvPage && !dock) pauseVoiceHardware.current();
  }, [onEnvPage, dock]);
  const [checking, setChecking] = useState<CheckItem[] | 'running' | null>(null);
  const runCheck = async () => { setChecking('running'); setChecking(await floorCheck(realEnv())); };

  /* ---- photos: kept the moment they are picked, labelled P1, P2 … ---- */
  const photoIn = useRef<HTMLInputElement>(null);
  /* A PHOTO IS STAMPED WITH WHERE AND WHEN (10 November, docs/FACTORY-WALK.md): the place the person last said they were, the moment
     it was taken — kept on the photo's turn of this conversation, the one photograph, never copied */
  const addPhotos = async (files: Blob[]) => {
    let savedId: string|undefined;
    const cid = await ensure();
    const chat = await getStudy(cid);
    const folder = chat && folderIdOf(chat);
    const project = folder ? await getStudy(folder) : undefined;
    const owner = chat && customerOfChat(chat, id => lines.find(l => l.id === id)?.clientName ?? '');
    const visitId = await (await import('../lib/visits')).captureVisitId(owner || (project && customerOfFolder(project)) || '');
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      const image = takingDownRef.current ? await fitWalkPhoto(f) : f;
      const at = Date.now(), blobKey = `talk-${uid()}`;
      await putBlob(blobKey, image);
      const here = ((await getStudy(cid))?.facts as WalkFacts | undefined)?.position;
      /* THE VISIT IN HAND (lib/visits, C3): the photo says it was taken on it — so the visit reads it even before any place is said */
      const row = walkPhotoRecord({ id: uid(), at, blobKey, mime: image.type || 'image/jpeg', ...(here ? { where: here } : {}), ...(visitId ? { visitId } : {}) });
      await appendTurn(patchStudy, cid, { ...row, ...(me ? { who: me } : {}) } as WalkTurn);
      savedId=row.id;
    }
    return savedId;
  };

  /* ---- A FACTORY DOCUMENT (docs/FACTORY-KNOWLEDGE.md F4): picked, read, kept as a factory source, its proposals on the draft ---- */
  const docIn = useRef<HTMLInputElement>(null);
  const [docPicked, setDocPicked] = useState<DocPicked | null>(null);
  /* A DOWNTIME FILE (10 November, docs/AI-TOOL-INTELLIGENCE.md): a CSV or Excel sheet with a reason column and minutes or counts is read
     here, in code, and kept on the conversation as IMPORTED evidence — never written into the line's timed stops, never sent to a model
     to read. Any other file is a factory document, as before. */
  const [imported, setImported] = useState<string | null>(null);
  const tryLossShift = async (file: File, client?: string, quiet = false): Promise<boolean> => {
    const r = await attachLossShift(ctx(), ensure, file, { ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(client ? { client } : {}) });
    if (r.took && !quiet) { setImported(r.says); setAttachAbilities('loss_shift'); }
    return r.took;
  };
  const tryDowntime = async (file: File, client?: string, quiet = false): Promise<boolean> => {
    const r = await importDowntime(ctx(), ensure, file, { ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(client ? { client } : {}) });
    if (r.took && !quiet) { setImported(r.says); setAttachAbilities('table'); }
    return r.took;
  };
  /* A WORKBOOK (docs/WORKBOOKS.md): an .xlsx of any size is read on this device in a background worker — never uploaded, never sent to
     the model — its progress shown here with a Stop; the colleague then asks it with workbook_profile, query_workbook and workbook_rows.
     A small downtime table is kept as imported downtime only when the loss report did not take the file, so the totals are said once. */
  const [wb, setWb] = useState<{ id: string; name: string; p?: Progress; said?: string; bad?: boolean; /** The workbook being read when several are — what Stop stops. */ stop?: string; /** Register id when read — for Luna can… */ sourceId?: string } | null>(null);
  const [attachAbilities, setAttachAbilities] = useState<ConnectionKind | null>(null);
  const wbRunning = useRef(new Set<string>());
  const wbList: ColleagueWorkbook[] = useMemo(() => ((facts as { workbooks?: ColleagueWorkbook[] } | undefined)?.workbooks ?? []), [facts]);
  useEffect(() => { if (sid.current && wbList.some(w => w.status === 'reading' && !wbRunning.current.has(w.id))) void settleWorkbooks(ctx(), wbRunning.current); }, [wbList, ctx]);
  const readWorkbookFile = async (file: File, origin?: FileOrigin, client?: string, conversationOnly = false): Promise<boolean> => {
    setImported(null); setAttachAbilities(null);
    const id = workbookId(file);
    const cid = await ensure();
    const c = { ...ctx(), conversationId: cid };
    const had = wbList.find(w => w.id === id && (w.status === 'ready' || w.status === 'partial'));
    if (had) {
      try {
        const profile = await workbooks().profile(id);
        /* read here before 16 November, when the file was not kept: keep it now, so the person's other devices can ask it too.
           A failure to keep it is said. The file is already read, so it is not read again in silence. */
        const src = conversationOnly || had.conversationOnly ? undefined : (await sourcesForChat(c)).find(x => x.facts.fileId === id);
        const kept = await keepWorkbookCopy(src?.id, id, file);
        if (!kept.ok) {
          setWb({ id, name: file.name, said: kept.said, bad: true });
          return true;
        }
        const ready = [{ id, name: file.name, status: had.status, localOnly: kept.kept !== 'kept', lineId: cur?.scope.lineId, client }];
        if (origin) await speakReady(c, ready);
        else await sayReceipt(cid, [{ ...ready[0], p: profile, description: src?.facts.description }]);
        setWb(current => current?.id === id ? null : current);
        return true;
      } catch { /* not on this device: read it again */ }
    }
    wbRunning.current.add(id);
    setWb({ id, name: file.name, p: { stage: 'opening it', done: 0, total: 1 } });
    /* read, noted, registered, kept and its first look said — one place for it (colleague/attachWorkbook), the exam reads through it too */
    try {
      await attachWorkbook(c, file, { conversationOnly, ...(origin ? { origin } : {}), ...(client ? { client } : {}), ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(cur?.scope.projectId ? { projectId: cur.scope.projectId } : {}), onProgress: prog => setWb(x => (x && x.id === id ? { ...x, p: prog } : x)) });
      setWb(current => current?.id === id ? null : current);
      return true;
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      setWb({ id, name: file.name, said: `“${file.name}” could not be read: ${why}`, bad: true });
      return false;
    } finally { wbRunning.current.delete(id); }
  };
  /* SEVERAL WORKBOOKS CHOSEN AT ONCE (20 November, docs/CONNECTED-LUNA.md — a file a month): each read on this device, then their
     first looks said in the order of their own dates, so each says what changed since the one before (colleague/attachWorkbook) */
  const readWorkbookFilesNow = async (given: (File | { file: File; origin?: FileOrigin })[], client?: string, conversationOnly = false) => {
    setImported(null); setAttachAbilities(null);
    const files = given.map(x => (x instanceof File ? x : x.file));
    const cid = await ensure();
    const c = { ...ctx(), conversationId: cid };
    const key = `several-${uid()}`;
    wbRunning.current.add(key);
    setWb({ id: key, name: `${files.length} workbooks`, p: { stage: 'opening them', done: 0, total: 1 } });
    let at = { i: 0, name: files[0]?.name ?? '' };
    const taken = new Set<string>();
    try {
      const attached = await attachWorkbooks(c, given, { conversationOnly,
        ...(client ? { client } : {}), ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(cur?.scope.projectId ? { projectId: cur.scope.projectId } : {}),
        onFile: (i, of, name) => { at = { i, name }; const f = files[i]; setWb(x => (x && x.id === key ? { ...x, name: `${name} (${i + 1} of ${of})`, ...(f ? { stop: workbookId(f) } : {}) } : x)); },
        onProgress: prog => setWb(x => (x && x.id === key ? { ...x, p: { ...prog, stage: `${at.name}, ${at.i + 1} of ${files.length} — ${prog.stage}` } } : x)),
      });
      for (const r of attached.read) taken.add(r.name);
      setWb(current => current?.id === key ? null : current);
    } finally { wbRunning.current.delete(key); }
    if (!conversationOnly) for (const f of files) void importDowntimeUnlessLossTook(f, taken.has(f.name), () => tryDowntime(f, client, true));
  };
  /* what was chosen in the attach box: several workbooks read together; otherwise the first file, as before */
  const pickDocs = (files: File[]) => {
    const books = files.filter(f => /\.(xlsx|xlsm|xls|xlsb|csv|tsv)$/i.test(f.name));
    if (books.length > 1) { readWorkbookFiles(books); return; }
    const first = books[0] ?? files[0];
    if (first) pickDoc(first);
  };
  const stopWorkbook = () => { if (wb) workbooks().stop(wb.stop ?? wb.id); };
  /* A FILE ALWAYS HAS A CUSTOMER (21 November, X1c — Rowland: "connect files to customer … think of it as tenant addresses"): known
     from the conversation's line, the customer in hand, or there being only one; asked — once, one tap — only when several are in use,
     all are shown and no line is chosen (colleague/WhoseSheet). Shut without an answer, nothing is connected. */
  const [whose, setWhose] = useState<{ customers: string[]; go: (customer: string) => void } | null>(null);
  const withCustomer = async (go: (customer?: string, conversationOnly?: boolean) => void, localWorkbook = false) => {
    let bound = study ? customerOfChat(study) : '';
    const project = (study && folderIdOf(study)) || folderId;
    if (!bound && project) {
      const folder = await getStudy(project);
      if (folder && isLunaFolder(folder)) bound = customerOfFolder(folder);
    }
    const active = await activeClientNow();
    if (bound && active.several && active.client && customerKey(active.client) !== customerKey(bound)) {
      setImported(`This conversation belongs to ${bound}. Start a new chat to add a file for ${active.client}.`);
      return;
    }
    if(active.personal && !bound && !cur?.scope.lineId){go(undefined,true);return;}
    const owner = await ownerFor(cur?.scope.lineId, bound);
    if ('owner' in owner) go(owner.owner);
    else if (localWorkbook) go(undefined, true);
    else setWhose({ customers: owner.ask, go });
  };
  const pickDoc = (file: File, origin?: FileOrigin, client?: string) => {
    if (client) pickDocNow(file, origin, client);
    else void withCustomer((customer, local) => pickDocNow(file, origin, customer, local), !origin && /\.(xlsx|xlsm|xls|xlsb|csv|tsv)$/i.test(file.name))
      .catch(() => setImported('Couldn’t check where this file belongs. Please try again.'));
  };
  const pickDocRef = useRef(pickDoc);
  pickDocRef.current = pickDoc;
  useEffect(() => {
    const take = () => { const p = takeLink(); if (p) pickDocRef.current(p.file, p.origin); };
    take();
    window.addEventListener(LINK_FILE_EVENT, take);
    return () => window.removeEventListener(LINK_FILE_EVENT, take);
  }, []);
  const readWorkbookFiles = (given: (File | { file: File; origin?: FileOrigin })[]) => void withCustomer((c, local) => void readWorkbookFilesNow(given, c, local), given.every(f => f instanceof File || !f.origin))
    .catch(() => setImported('Couldn’t check where these files belong. Please try again.'));
  const pickDocNow = (file: File, origin?: FileOrigin, client?: string, conversationOnly = false) => {
    if (/\.(xlsx|xlsm|xls|xlsb|csv|tsv)$/i.test(file.name)) {
      void readWorkbookFile(file, origin, client, conversationOnly).then(took => conversationOnly ? undefined : importDowntimeUnlessLossTook(file, took, () => tryDowntime(file, client, true)));
      return;
    }
    if (isChatDocument(file)) { void readChatDocument(file, origin, client); return; }
    void tryLossShift(file, client).then(loss => {
      if (loss) return;
      void tryDowntime(file, client).then(took => { if (!took) pickFactoryDoc(file); }).catch(() => pickFactoryDoc(file));
    }).catch(() => pickFactoryDoc(file));
  };
  const readChatDocument = async (file: File, origin?: FileOrigin, client?: string) => {
    const cid = await ensure();
    const c = { ...ctx(), conversationId: cid };
    const id = `doc-${file.name}-${file.size}`;
    setWb({ id, name: file.name, p: { stage: 'reading it', done: 0, total: 1 } });
    try {
      await attachDocument(c, file, { ...(origin ? { origin } : {}), ...(client ? { client } : {}), ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(cur?.scope.projectId ? { projectId: cur.scope.projectId } : {}) });
      setWb(current => current?.id === id ? null : current);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      setWb({ id, name: file.name, said: `“${file.name}” could not be read: ${why}`, bad: true });
    }
  };
  const pickFactoryDoc = (file: File) => {
    const fd = factoryDraftFor(facts?.drafts ?? []);
    const line = cur?.scope.lineId ? lines.find(l => l.id === cur.scope.lineId) : undefined;
    setDocPicked({ file, client: fd?.factory?.client.value ?? line?.clientName ?? '' });
  };
  const readDoc = async (file: File, client: string, day: string): Promise<{ ok: boolean; says: string }> => {
    const cid = await ensure();
    const r = await readFactoryDocument(file, file.name);
    if (!r.ok) return { ok: false, says: r.why };
    const t = await takeDocument({ ...ctx(), conversationId: cid }, {
      client, file: { name: file.name, blob: file, mime: file.type }, text: r.text, readBy: r.readBy,
      ...(day ? { day } : r.day ? { day: r.day, ...(r.dayQuote ? { dayQuote: r.dayQuote } : {}) } : {}), items: r.items, ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}),
    });
    if (!t.ok) return { ok: false, says: t.why };
    const src = await getStudy(t.sourceId);
    await appendAction(patchStudy, cid, { callId: uid(), name: 'factory_source', title: 'Read a factory document', status: 'done', says: t.says, refs: src ? [{ kind: 'study', id: src.id, label: src.name, href: studyHref(src) }] : [], at: Date.now() });
    const offer = [t.says, FORMAT_ASK].filter(Boolean).join(' ');
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: offer, byCode: true, suggestions: [...FORMAT_CHIPS_UPLOAD] } as ColleagueTurn);
    return { ok: true, says: [t.says, ...r.notes, ...t.refused].join(' ') };
  };

  /* A MACHINE'S OWN DOCUMENT (13 November, docs/ASSET-DOCUMENTS.md): kept on its machine, its pages read in code — no request sent.
     The conversation is told (a step with what was found), so "build the PM list from it" has its document. */
  const keepDoc = async (file: File, o: { lineId: string; machine: string; docKind: DocKind }): Promise<{ ok: boolean; says: string }> => {
    const cid = await ensure();
    const r = await keepMachineDoc({ file, fileName: file.name, lineId: o.lineId, machine: o.machine, docKind: o.docKind, conversationId: cid, ...(me ? { by: me } : {}) });
    if (!r.ok) return { ok: false, says: r.why };
    await machineOntoLine(o.lineId, o.machine).catch(() => undefined);
    await appendAction(patchStudy, cid, { callId: uid(), name: 'machine_document', title: 'Kept a machine’s document', status: 'done', says: `${r.says} [document ${r.doc.id}]`, refs: [{ kind: 'study', id: r.doc.id, label: r.doc.name, href: `/lines/${o.lineId}?view=machines` }], at: Date.now() });
    setAttachAbilities('manual');
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: `${r.says} ${FORMAT_ASK}`, byCode: true, suggestions: [...FORMAT_CHIPS_UPLOAD] } as ColleagueTurn);
    return { ok: true, says: r.says };
  };

  /* SHOW ME (21 November, docs/LUNA-AGENT.md G2b): what changed in a file Luna read by herself, written into the conversation as her
     turn — worked in code (colleague/knows changedSaid), no AI asked. The file needs no attaching: she answers from it by its id. */
  const showChanged = async (s: Source) => {
    const cid = await ensure();
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: changedSaid(s), byCode: true } as ColleagueTurn);
  };
  const showDigest = async (text: string, client: string) => {
    const cid = await ensure();
    const [chat, active, workspaces] = await Promise.all([getStudy(cid), activeClientNow(), listWorkspaces()]);
    const key = customerKey(client);
    const lineClient = (line?: string) => workspaces.find(w => w.id === line)?.clientName || '';
    if (!chat || chat.deletedAt || (chat.facts as { archivedChat?: boolean }).archivedChat ||
        (chat.ownerId && chat.ownerId !== session?.user.id) || active.personal || !key || customerKey(active.client) !== key ||
        customerKey(customerOfChat(chat, lineClient)) !== key || sid.current !== cid) return false;
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text, byCode: true } as ColleagueTurn);
    return true;
  };
  /* THE ONE THING THAT WANTS THEM (5 December, rung 4): Today's own sentence, written in code, then the page it already points at. */
  const showStands = async (item: { says: string; to: string }) => {
    const cid = await ensure();
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: item.says, byCode: true } as ColleagueTurn);
    nav(item.to);
  };

  /* ---- ASKING — the client loop (colleague/colleagueAsk) ---- */
  const [asking, setAsking] = useState<string | null>(null);
  /* G6 (23 November): hand an open job to the server when the app goes out of sight (docs/LUNA-G6-SERVER.md). */
  const handoffRef = useRef({ sid: '', cur: undefined as Thread | undefined, asking: null as string | null, labels: new Map<string, string>() });
  useEffect(() => { handoffRef.current = { sid: sid.current ?? '', cur, asking, labels }; });
  useEffect(() => {
    const hand = (leaving: boolean) => {
      if (!leaving && document.visibilityState !== 'hidden') return;
      void (async () => {
        const h = handoffRef.current;
        if (!h.sid || !shouldHandOff(h.cur, { asking: !!h.asking, leaving })) return;
        const client = await activeClientNow().then(a => a.client).catch(() => '');
        const focus = await conversationFocus(h.sid, { names: nameOf, placeKind: x => { const w = places.find(l => l.id === x); return w && isAreaPlace(w) ? 'area' : 'line'; }, photos: [] });
        await handOpenJobToServer(h.sid, h.cur, focus, longDay(), client, preferencesText() || undefined, h.labels);
      })();
    };
    const seen = () => hand(false);
    const leave = () => hand(true);
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('pagehide', leave);
    };
  }, [places, nameOf]);
  const mergeServerJob = async (row: ServerJobRow) => {
    const cid = row.conversation_id;
    const turnId = 'server-job-' + row.id;
    // A job can be offered twice if the acknowledgement was lost. Persist the
    // answer against its original thread once, then verify it before clearing.
    await patchStudy(cid, cur => {
      const f = factsOfConversation(cur);
      if (f.turns?.some(t => t.id === turnId)) return {};
      const thread = f.threads?.find(t => t.id === row.thread_id);
      const turn = { id: turnId, at: Date.now(), who: WHO, kind: 'reply', text: serverJobSaid(row),
        actionScope: {...(thread?.scope ?? {})}, ...(row.snapshot.job ? { job: row.snapshot.job } : {}) } as ColleagueTurn;
      const threads = f.threads?.map(t => t.id === row.thread_id ? { ...t, job: row.snapshot.job ?? t.job, handToServer: undefined } : t);
      return {facts:{...f, turns:[...(f.turns ?? []),turn], threads} as typeof cur.facts};
    });
    const saved = await getStudy(cid);
    if (!saved || saved.deletedAt || !factsOfConversation(saved).turns?.some(t=>t.id===turnId))
      throw new Error('The original conversation is unavailable.');
    await reload();
  };
  /* STOP (21 November, docs/LUNA-AGENT.md): now that a job is carried on by the app for several goes, the person can stop her at any
     moment — the loop looks at this before every round and every step; what she had done is kept */
  const stopAsk = useRef(false);
  const [stopping, setStopping] = useState(false);
  const [words, setWordsState] = useState('');
  const wordsRef = useRef('');
  const setWords = (w: string) => { wordsRef.current = w; setWordsState(w); };
  const waits = useRef(new Map<string, (yes: boolean) => void>());
  const [, setWaitTick] = useState(0);
  /* the card the microphone is listening for a "yes, do it" on; what each card was answered with out loud; what of
     this turn's words has been spoken already (before a card) */
  const draftCard = useRef<string | null>(null);
  const hearFor = useRef<string | null>(null);
  const saidFor = useRef(new Map<string, string>());
  const spokenSoFar = useRef('');

  const visualDismissed = useRef(false);
  const exportDocument = async (cid: string, options: Parameters<typeof exportWrittenDocument>[1]) => {
    let artifact: HtmlArtifact | undefined;
    let words: string;
    try {
      artifact = await exportWrittenDocument(cid, options);
      words = `I saved “${artifact.title}” as HTML in Artifacts.`;
    } catch (e) { words = e instanceof Error ? e.message : 'I couldn’t save the HTML file.'; }
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true, ...(artifact ? { artifactId: artifact.id } : {}) });
    if (artifact && shownNow.current) showWork(artifactRef(artifact.id, artifact.title), { made: true });
    return words;
  };
  const ask = async (cid: string, prepared?: PreparedWork) => {
    visualDismissed.current = false;
    if (asking || !aiModeOn()) return;
    const replyId = uid();
    const chatBeforeAsk = await getStudy(cid);
    if (!chatBeforeAsk || sid.current !== cid) return;
    const factsBeforeAsk = factsOfConversation(chatBeforeAsk);
    const conversationRoom = factsBeforeAsk.room;
    const before = requestHistory(turnsOfConversation(factsBeforeAsk));
    const fresh = unansweredTurns(before);
    if (!fresh.length) return;
    const at = Math.max(Date.now(), fresh[fresh.length - 1].at + 1);
    const originalRequest = pendingRequest(before);
    const brief = originalRequest?.workBrief;
    const input = fresh.filter(t => t.kind === 'typed' || t.kind === 'said');
    const newest = input[input.length - 1];
    const retry = !!newest && retryWords(newest.text ?? newest.heard ?? '');
    const waiting = [...before].reverse().find(t => t.kind === 'reply' && !!t.answering && !t.struck);
    const was = waiting && (!waiting.inReplyTo || waiting.inReplyTo === originalRequest?.id) ? waiting : undefined;
    saidAt.current = fresh.reduce((m, t) => Math.max(m, t.at), 0);
    const rid = was?.id ?? replyId;
    // Don't assign an older failed reply (or its writes) to a new instruction.
    if (was) await changeTurn(patchStudy, cid, rid, t => ({ ...t, answering: 'waiting', at, why: undefined, inReplyTo: originalRequest?.id }));
    else await appendTurn(patchStudy, cid, { id: rid, at, who: WHO, kind: 'reply', answering: 'waiting', used: [], inReplyTo: originalRequest?.id });
    setAsking(rid); setWords(''); spokenSoFar.current = '';
    stopAsk.current = false; setStopping(false);
    speechCut.current = false;
    /* THE VOICE CONVERSATION: the reply said sentence by sentence as each round's words come — the first heard while the rest is
       still being worked out; when all of it is said the microphone opens again (reopen). `vUpTo` is how far into the reply's
       spoken words the voice has been handed. */
    const spokenNow = voiceOn.current;
    const controller = new AbortController();
    activeRequest.current = controller;
    let vUpTo = 0;
    const vDone = (finished: boolean) => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); };
    const vFeed = (w: string, done: boolean) => {
      /* (interrupted: nothing more of this answer is said — its words are still written) */
      if (!spokenNow || !voiceOn.current || speechCut.current) return;
      const n = nextChunks(w, vUpTo, done);
      if (!n.chunks.length) return;
      if (!queueActive()) { queueStart(vDone); vMove({ type: 'reply-words' }); }
      for (const c of n.chunks) { queuePush(c); setSaying(c); }
      vUpTo = n.upTo;
      spokenSoFar.current = w;
    };
    const savedReportNames = new Set<string>();
    const interruptedMessage = (why: string) => savedReportNames.size
      ? 'Saved: ' + [...savedReportNames].join(', ') + '. Luna could not finish the reply.' : why;
    try {
      const asked = before.filter(t => t.id !== rid && !(retry && input.includes(t) && retryWords(t.text ?? t.heard ?? '')));
      const history = originalRequest ? asked.slice(0, asked.indexOf(originalRequest)) : asked;
      const wordsOf = (t: ColleagueTurn) => t.text ?? t.heard ?? '';
      // Keep a short creation instruction separate from the preceding
      // dictated evidence. All those turns still reach the same conversation.
      const creationTurn = originalRequest && originalRequest.id===newest?.id &&
        (brief?.output==='document'||brief?.output==='presentation') && !!writingRequest(wordsOf(originalRequest));
      const discussionDraft = creationTurn && /\b(?:what we (?:agreed|discussed|decided|just covered)|our (?:discussion|conversation|agreement)|this (?:discussion|conversation|chat)|these notes)\b/i.test(wordsOf(originalRequest));
      const single = originalRequest && (input.length === 1 || retry || creationTurn);
      const latestWords = single ? wordsOf(originalRequest) : input.map(wordsOf).join(' ');
      const reports = outputsOfConversation(chatBeforeAsk).reports;
      const artifacts = brief?.focus?.kind === 'artifact'
        ? await artifactsInHand({...ctx(),conversationId:cid},folderId) : outs.artifacts;
      const pause = async (text: string, recovered?: CapRef) => {
        await changeTurn(patchStudy, cid, rid, t => {
          const steps = t.used ?? [];
          const used: Used[] = recovered && !steps.some(s => s.status === 'done' && s.refs.some(r => r.kind === recovered.kind && r.id === recovered.id))
            ? [...steps, {name:'build_report',callId:rid,at,kind:'local',status:'done',title:'Saved document',says:text,refs:[recovered]}] : steps;
          return {...t, answering:undefined, byCode:true, text, used};
        });
        if (hall) setHallGlass(text);
        if (spokenNow && voiceOn.current && !speechCut.current) { vMove({type:'reply-words'}); setSaying(text); speak(text,vDone); }
      };
      if (brief && originalRequest) {
        const changed = workChanged(brief,cid,originalRequest.id,factsBeforeAsk,history,{reports,artifacts});
        if (changed) return await pause(changed);
        if (was && was.inReplyTo === originalRequest.id && !currentThread(factsBeforeAsk.threads ?? [])?.job) {
          const saved = recoveredDocument(brief,reports);
          if (saved) return await pause('I found the saved document “'+saved.label+'”. Here’s the current version.',saved);
        }
      }
      if ((was || retry) && !originalRequest && input.length)
        return await pause('What would you like me to try again?');
      const target = brief ? workRef(brief.focus) : (workOpen || fromDashboardShelf ? work : null);
      const selection = brief ? (brief.focus?.kind === 'artifact' ? brief.focus.selection : undefined) : drilled.current;
      let reportNumber = 0;
      let assignmentNumber = 0;
      const photos = fresh.filter(t => t.kind === 'photo' && t.media);
      const previous = [...asked].reverse().find(t => !t.struck && t.kind === 'reply' && !t.answering);
      if (trialRequest(latestWords) && (photos.length || previous?.artifactId)) {
        const access = () => artifactsInHand({...ctx(),conversationId:cid},folderId);
        const plans = (await access()).filter(f => f.format==='observation-sheet');
        if (plans.some(f=>f.conversationId===cid) || (plans.length && photos.length && /trial|study|filled|completed/i.test(latestWords))) {
          const respond = async (text:string, trial?:TrialReading) => {
            if(stopAsk.current || controller?.signal.aborted) {text='I stopped reading the trial.';trial=undefined;}
            await changeTurn(patchStudy,cid,rid,t=>({...t,answering:undefined,text,trial}));
            if (hall) setHallGlass(text);
            if(spokenNow && voiceOn.current && !speechCut.current) {vMove({type:'reply-words'});setSaying(text);speak(text,vDone);}
            else if(!speechCut.current && voiceRef.current.speakOn) speak(text,reopen);
          };
          if(!photos.length) return await respond('Please attach a photo of the completed sheet with the reference and readings visible.');
          if(photos.length>TALK_LIMITS.images) return await respond('Please send up to '+TALK_LIMITS.images+' completed pages together. I haven’t combined any yet.');
          const named = photoLabels(asked);
          const images: {photo:string;data:string}[] = [];
          const photoIds = new Map<string,string>();
          for (const turn of photos) {
            const photo=named.get(turn.id);
            const data=turn.media && await pictureForAssistant(turn.media.blobKey,TALK_LIMITS.imageBytes);
            if(!photo || !data) return await respond('I couldn’t open one of the photographs. Please attach the completed pages again.');
            images.push({photo,data});
            photoIds.set(photo,turn.id);
          }
          const { client }=await activeClientNow();
          const body = {task:'colleague' as const,today:longDay(),conversationId:cid,...(client?{client}:{}),images,
            turns:[...conversationInput(photos,named).turns,{role:'person' as const,text:trialTranscription,at:new Date(at).toISOString()}]};
          const result=await invokeColleague(body,undefined,controller?.signal);
          if(!result.ok) {
            if(stopAsk.current) return await respond('');
            await changeTurn(patchStudy,cid,rid,t=>({...t,answering:'failed',why:result.why}));
            if(spokenNow) vMove({type:'trouble',fatal:false});
            return;
          }
          const current = await getStudy(cid);
          const active = current && turnsOfConversation(factsOfConversation(current));
          if(!active || !photos.every(photo=>active.some(t=>t.id===photo.id&&!t.struck))) return await respond('The photos changed. Please send the pages you want me to use.');
          const reading = readTrial(result.calls?.length?'':result.reply,photoIds,await access(),cid,active);
          return await respond(reading.words,reading.trial);
        }
      }
      const {continuation,plan} = (single && !retry && prepared) ||
        prepareWork(latestWords, single ? history : asked, currentThread(factsBeforeAsk.threads ?? [])?.scope.lineId ?? manualLineId, !brief || !!brief.continuation);
      if (single && brief && (brief.output !== plan.output || !!brief.continuation !== !!continuation))
        return await pause('The original request has changed. What would you like me to make now?');
      const {request, writing, site, note, digital} = plan;
      const instrument = plan.design?.design;
      const blank = !site && !!(writing || digital) && standaloneForm(request);
      const restricted = !!site || blank;
      const modelTurns = continuation ? asked.map(turn => turn.id === originalRequest?.id
        ? {...turn,text:request,heard:request} : turn) : asked;
      const programme=writing?.kind==='transformation programme';
      const weeks=programme ? cadence(request) ?? 2 : undefined;
      const chosenProgramme=target?.kind==='convreport'?reports.find(r=>r.programme&&target.id===r.id+'@'+r.version):undefined;
      const revisable=!restricted && !factsBeforeAsk.note && !programme;
      const editingTrial=revisable && !writing && experimentRequest(request,!!chosenProgramme);
      const trialSource=editingTrial && (!target || chosenProgramme)
        ? await programmeSource(cid,ctx().userId,currentChatOnly(request),chosenProgramme?.id) : undefined;
      const trialPlan=trialSource?.report.programme;
      const experiment=trialPlan && experimentDepartment(trialPlan,request);
      if(editingTrial && (!experiment || !trialSource || trialSource.selection.folder!==folderIdOf(chatBeforeAsk) ||
          (chosenProgramme && trialSource.report.version!==chosenProgramme.version)))
        return await pause('Open the programme and name one department whose experiment you want to revise. I have left the proposal unchanged.');
      const trialDraft=trialSource && trialPlan && experiment ? {
        source:{conversation:trialSource.conversation,id:trialSource.report.id,version:trialSource.report.version},
        weeks:trialPlan.weeks,selection:trialSource.selection,experiment,reviseEvidence:revisesEvidence(request),
      }:undefined;
      const sequence=revisable && sequenceRequest(request,!!chosenProgramme);
      const revisedWeeks=revisable ? (sequence?cadence(request):changeCadence(request)) : undefined;
      if (programme && (!weeks||restricted||factsBeforeAsk.note))
        return await pause('For a private programme draft, describe the departments and choose two or three weeks per module in chat.');
      if (sequence || revisedWeeks!==undefined) {
        if (revisedWeeks===0)return await pause('Should every module run for two or three weeks? I have left the programme unchanged.');
        const record=target?.kind==='convreport'&&!chosenProgramme?undefined:
          await programmeSource(cid,ctx().userId,currentChatOnly(request),chosenProgramme?.id);
        if (!record?.report.programme)return await pause('Open the programme you want to revise so I can keep the other drafts intact.');
        const plan=record.report.programme;
        const order=sequence?requestedOrder(plan,request):undefined;
        const turn=originalRequest?.id ?? newest?.id;
        if(sequence && (!order||!turn))
          return await pause('Which departments should change places? The current order is '+plan.modules.map(m=>m.name).join(' → ')+'. I have left the programme unchanged.');
        const nextWeeks=revisedWeeks??plan.weeks;
        if (plan.weeks===nextWeeks && (!order||order.every((name,i)=>plan.modules[i].name===name)))
          return await pause('That edition already uses this order and cadence.');
        if (stopAsk.current || controller?.signal.aborted || sid.current!==cid)return;
        const source={conversation:record.conversation,id:record.report.id,version:record.report.version};
        const draft={weeks:nextWeeks,source,selection:record.selection,sequence:order&&turn?{order,turn}:undefined};
        const result=await runCall({...ctx(),conversationId:cid,reportOperation:rid+(sequence?':sequence':':cadence'),programmeDraft:draft},
          {id:rid,name:'build_report',input:{title:record.report.title}},{confirmed:false});
        if(!result.ok)return await pause(result.why);
        await pause(result.says+' The original is unchanged.',result.show);
        if (result.show && sid.current===cid && !visualDismissed.current) showWork(result.show,{made:true});
        return;
      }
      const intent = !editingTrial && !restricted && !factsBeforeAsk.note && strategyIntent(request);
      // On a phone the sheet closes before the consultant can type. Resolve "this
      // proposal" only from the immediately preceding reply in this conversation.
      const preceding = history[history.length-1];
      const previousOutputs = !target && !restricted && !factsBeforeAsk.note && !preceding?.struck &&
        preceding?.kind === 'reply' && /\b(?:this|that) (?:proposal|strategy|A3|condition|step)\b/i.test(request)
        ? preceding.used?.filter(step => step.status === 'done').flatMap(step => step.refs) : undefined;
      const lastOutput = previousOutputs?.length === 1 ? previousOutputs[0] : undefined;
      const proposal = lastOutput?.kind === 'convreport' && reports.some(r => r.strategy && lastOutput.id === r.id + '@' + r.version)
        ? lastOutput : null;
      const open = !editingTrial && !site && !writing && sid.current === cid
        ? openDocumentRevision(request, target ?? proposal, reports, artifacts) : undefined;
      const selectedProposal = intent === 'revise' && target?.kind === 'convreport' && sid.current === cid
        ? reports.find(r => r.strategy && target.id === r.id + '@' + r.version) : undefined;
      const strategy = intent === 'revise' || open?.report.strategy
        ? await strategySource(cid, ctx().userId, currentChatOnly(request), open?.report.strategy ? open.report.id : selectedProposal?.id)
        : undefined;
      if ((intent === 'revise' || open?.report.strategy) && !strategy)
        return await pause('Open the strategy proposal you want to change so I can keep the other conditions intact.');
      const additional: unknown[] = [];
      const strategyDraft = strategy ? {source:strategy.source,additional} : writing && writing.kind==='strategy A3' ? {create:true as const} : undefined;
      const revision = strategy ? {report:strategy.report,html:false} : open;
      const turnContext = () => ({...ctx(), readingWords: latestWords, strategyDraft, programmeDraft:trialDraft ?? (weeks?{weeks}:undefined)});

      const workingPreferences = () => blank ? manufacturingBrief(request) : [houseRulesText(houseRulesNow()), preferencesText(), practiceHint(session?.user.id, request), meetingRecall(request, asked), manufacturingBrief(request)].filter(Boolean).join('\n');
      const gallery = graphsRequested(request) || /\b(?:diagrams|forms|documents|reports)\b/i.test(request);
      const named = photoLabels(asked);
      const images: { photo: string; data: string }[] = [];
      const compareTrials=comparesTrials(latestWords,!!chosenProgramme);
      const handover=!compareTrials && (chosenProgramme || folderIdOf(chatBeforeAsk))
        ? handoverQuestion(latestWords,history) : undefined;
      const proposalQuestion=revisable && !writing && !revision && !previousWalkQuestion(latestWords)
        && (!target || target.kind==='convreport') && (!!handover || compareTrials || asksAboutProgramme(latestWords,!!chosenProgramme));
      const isolated=proposalQuestion || editingTrial;
      const photoTurns = blank || isolated ? [] : site ? selectPhotoTurns(asked,request,site.subject,named) : asked.filter(x => x.kind === 'photo' && !x.struck && x.media);
      for (const t of photoTurns.slice(-TALK_LIMITS.images)) {
        const photo = named.get(t.id);
        const data = t.media ? await pictureForAssistant(t.media.blobKey, TALK_LIMITS.imageBytes) : undefined;
        if (photo && data) images.push({ photo, data });
      }
      const photosKeys = asked.filter(x => x.kind === 'photo' && x.media).map(x => ({ label: named.get(x.id) ?? 'P0', key: x.media?.blobKey ?? '', said: photoSaid(named.get(x.id) ?? 'P0', x as WalkTurn) }));
      /* remaining small talk skips files / Today; a work ask starts them now so the first gateway round does not wait in a line */
      const fastStart = isolated || !site && !images.length && (!!fastChatKind(latestWords) || asksForChatRecall(latestWords));
      const focusExtra = { preferredName: chosenName, ...(screenRef.current ? { screen: screenRef.current } : {}), names: nameOf, placeKind: (x: string) => isAreaPlace(places.find(w => w.id === x)) ? 'area' : 'line', photos: photosKeys };
      const focusedConversation = async (focus = conversationFocus(cid, focusExtra, ctx())) => {
        const base = await focus;
        if (revision) {
          if (strategy) return revisionContext(strategy.report) + '\nSend all requested changes together in this reply. Use one build_report replace call per changed section, with its sectionId. Count conditions from 1 after Purpose. Keep all other sections unchanged.\n' + base;
          const study = await getStudy(cid);
          const current = study && outputsOfConversation(study).reports.find(r => r.id === revision.report.id);
          return current ? revisionContext(current) + '\n' + base : base;
        }
        if (target?.kind !== 'artifact') return base;
        const allowed = await artifactsInHand({...ctx(), conversationId: cid}, folderId);
        const current = allowed.find(artifact => artifact.id === target.id);
        if (!current) return base;
        if (!current.recipe || !(walkReference.test(latestWords) || referencesReview(latestWords)))
          return [base,openDashboardContext(current,selection)].filter(Boolean).join('\n');
        const { decisionEvidence } = await import('../colleague/decisionEvidence');
        const evidence = await decisionEvidence({...ctx(),conversationId:cid},latestWords,current,allowed);
        if (evidence === null) return 'The dashboard or access changed. Ask to reopen the dashboard. Do not infer a change or an outcome.';
        if (!evidence) return [base,openDashboardContext(current,selection)].filter(Boolean).join('\n');
        // Reserve the front of the bounded gateway context for the selected evidence.
        return [evidence, openDashboardContext(current, selection), base].filter(Boolean).join('\n');
      };
      const first = restricted || fastStart ? undefined : firstConversationRound(cid, focusExtra, ctx());
      let focusOnce = first && focusedConversation(first.focus);
      const earlierOnce = first?.earlier ?? Promise.resolve([]);
      const inHandOnce = (first?.client ?? activeClientNow().then(a => a.client)).catch(() => '');
      const sourcesUsed = new Set<string>();
      const instructions = discussionDraft && writing && !site && !blank
        ? history.filter(t=>!t.struck&&(t.kind==='said'||t.kind==='typed')).map(wordsOf).filter(s=>s.trim()) : undefined;
      if (instructions) {
        if(!instructions.length) {
          return await pause('What did the team agree that I should include?');
        }
        sourcesUsed.add('Draft based on this conversation. Check the agreement before use.');
      }
      if (blank) sourcesUsed.add('Blank form designed from your instructions.');
      if (site && note) sourcesUsed.add('Based on your description in this conversation.');
      if (site && images.length) sourcesUsed.add('Based on your attached photo ' + images.map(i=>i.photo).join(', ') + '.');
      const requiredFiles = new Set<string>();
      const basis = () => requiredFiles.size ? '' : [...sourcesUsed].join(' ');
      const needSource = async (missing?: string) => {
        if (!site) return;
        const words = [missing,sourceQuestion(site.subject)].filter(Boolean).join(' ');
        await changeTurn(patchStudy,cid,rid,t => ({...t, answering:undefined, byCode:true, text:words, sourceBrief:site, suggestions:['Use a general example']}));
        if (hall) setHallGlass(words);
        if (spokenNow && voiceOn.current) { vMove({type:'reply-words'}); setSaying(words); speak(words,vDone); }
      };
      const selectedFiles = async (): Promise<AuthorSource[]> => {
        if (!site) return [];
        const files: AuthorSource[] = availableBooks(factsBeforeAsk).map(w=>({kind:'workbook',id:w.id,name:w.name}));
        files.push(...await chatDocumentSources(factsBeforeAsk.actions ?? []));
        const attached = pickAuthorSources(request, files);
        if (attached.length && allFilesSelected(request,attached)) return attached;
        if (!namesFile(request) && !/[“"].+[”"]/i.test(request)) return attached;
        const { candidatesForRequest } = await import('../capabilities/data');
        const available = await candidatesForRequest({...ctx(),conversationId:cid},{words:request});
        const data: AuthorSource[] = available.filter(s=>s.facts.kind!=='document' && (s.facts.status==='ready'||s.facts.status==='partial'))
          .map(s=>({id:s.id,kind:'data',name:s.facts.fileName || s.facts.name}));
        return pickAuthorSources(request,[...files,...data.filter(s=>!attached.some(a=>a.name===s.name))]);
      };
      const selected = await selectedFiles();
      if (site) {
        if (brief?.files && !sameFiles(brief.files,selected))
          return await pause('The source documents changed before I could finish. Which should I use now?');
        if (brief && originalRequest && !brief.files && selected.length) {
          const files = selected.map(({id,kind}) => ({id,kind}));
          await changeTurn(patchStudy,cid,originalRequest.id,t => ({...t,workBrief:{...brief,files}}));
        }
        if (!selected.length && (site.subject==='document' || /\b(?:uploaded|attached) (?:document|manual|file|workbook)\b/i.test(request))) { await needSource(); return; }
        if (!allFilesSelected(request,selected)) {
          await needSource('I couldn’t find every file named in your request.');
          return;
        }
        const missingPhotos = requestedPhotoLabels(request).filter(label=>!images.some(i=>i.photo===label));
        if (missingPhotos.length) {
          await needSource('I couldn’t read ' + missingPhotos.join(', ') + '.');
          return;
        }
        if (namesFile(request) || site.subject==='document' || /\b(?:uploaded|attached) (?:document|manual|file|workbook)\b/i.test(request)) for (const file of selected) requiredFiles.add(file.id);
        if (!basis() && !selected.length) { await needSource(); return; }
      }
      const briefOutputs = new Set<string>();
      const steps = new Map<string, Used>();
      /* the customer in hand goes with the request for the usage record only (cost by customer) */
      const [inHand, earlier] = await Promise.all([inHandOnce, earlierOnce]);
      const delivered = () => [...steps.values()].some(step => step.status === 'done' &&
        step.refs.some(r => r.kind === 'convreport' || (step.name === 'write_document' && r.kind === 'study')));
      if (writing) setWords('Preparing your '+writing.kind.toLowerCase()+'…');
      const savedDocument = () => {
        const names = [...savedReportNames];
        return names.length===1 ? 'I’ve saved “'+names[0]+'”. You can open it here.' : undefined;
      };
      const recallFolder = folderIdOf(chatBeforeAsk);
      const end = await colleagueLoop({
        ...(inHand ? { client: inHand } : {}),
        ...(isolated ? {turns:[{role:'person' as const,text:latestWords,at:new Date(at).toISOString()}]} : restricted ? {turns: [{role:'person' as const,text:[request,note && !request.includes(note) ? 'My description: '+note : ''].filter(Boolean).join('\n'),at:new Date(at).toISOString()}]} : conversationInput(modelTurns, named)),
        worked: restricted || isolated ? [] : workedInCode(asked),
        earlier,
        ...(proposalQuestion ? {
          programmeFocus: async () => {
            const missing=handover ? needHandover : needProgramme;
            if (target && !chosenProgramme) return missing;
            const source=await programmeSource(cid,ctx().userId,currentChatOnly(latestWords) || !!handover && currentChatOnly(handover),chosenProgramme?.id,
              {words:latestWords,compare:compareTrials,handover,before:originalRequest?.at ?? input[0]?.at ?? at});
            if (!source || source.selection.folder!==recallFolder || sid.current!==cid ||
                (chosenProgramme && source.report.version!==chosenProgramme.version)) return missing;
            if(handover)return source.handover ?? missing;
            if(compareTrials)return comparisonEvidence(source.comparison);
            return programmeEvidence(source.report,trialQuestion(latestWords)?source.quotes:undefined);
          },
        } : !restricted && previousWalkQuestion(latestWords) ? {
          recallFocus: async () => {
            // A combined question is still read-only, but needs both the walk and the displayed edition.
            if (target?.kind === 'artifact' && referencesReview(latestWords)) return focusedConversation();
            const { previousWalkEvidence } = await import('../capabilities/memory');
            return previousWalkEvidence(cid, ctx().userId, latestWords, at);
          },
        } : !restricted && recallFolder && !factsBeforeAsk.note && !currentChatOnly(latestWords) ? {
          recallFocus: () => earlierProjectMessages(cid, ctx().userId, latestWords, recallFolder),
        } : {}),
        /* THE SECOND LOOK: an answer that leaves her own plan open is sent back to her once (colleague/colleagueAsk) */
        unfinished: async ran => {
          if (blank) return;
          const job = currentThread(factsOfConversation((await getStudy(cid)) as ToolStudy).threads ?? [])?.job;
          if (!job || !jobOpen(job)) return undefined;
          const touched = ran.has('plan_job') || ran.has('job_step')
            || ((ran.has('build_report') || ran.has('write_document') || ran.has('make_report')) && job.steps.some(s => s.status === 'todo' || s.status === 'doing'));
          return touched ? stepsOpenSaid(job) : undefined;
        },
        ...(images.length ? { images } : {}),
        focus: () => {
          if (blank) return 'Create a new empty form from this request alone. No stored observations or examples. Leave entry spaces blank. Do not open records or update an existing document.';
          if (site) return [basis(), ...selected.map(f=>f.kind + ' “' + f.name + '” [' + f.id + ']')].filter(Boolean).join('\n');
          if(trialDraft)return JSON.stringify({title:trialSource?.report.title,purpose:trialPlan?.purpose,
            module:trialPlan?.modules.find(m=>m.name===experiment)});
          if (focusOnce) { const p = focusOnce; focusOnce = undefined; return p; }
          return focusedConversation();
        },
        today: longDay(),
        conversationId: cid,
        preferences: isolated ? () => editingTrial ? (trialDraft?.reviseEvidence ? evidenceInstructions : experimentInstructions) : '' : digital || plan.output === 'procedure' ? () => [workingPreferences(),plan.instructions].join('\n') : plan.dashboard ? () => [workingPreferences(), 'This turn asks for an HTML dashboard. Use the decision and audience to choose the layout, comparisons and drill-downs from actual workbook contents. Give evidence for a useful next investigation. Use the available data tools to produce the requested charts or report sections. If they named KPIs, query those columns. If they asked for the KPIs in the connected data, inspect the relevant files available to this conversation. For a combined dashboard work each requested KPI from its own workbook, identify the source file and sheet, and return a result reference for each. Use dates and lines from each source for comparable trend and breakdown views where available. If a named source cannot be read, explain the missing coverage. Combine measures across files only with verified keys, units, grain and denominators. The app assembles and saves the dashboard after those results exist, and turns on continuous tracking when they asked for it. Describe the findings. Never invent a figure.'].filter(Boolean).join('\n') : writing ? () => [writingGuidance(writing.kind,request), 'Stay in this conversation. A place named for the document is a label. Do not open setup or create site records. When the brief is sufficient use build_report now without asking for permission to draft it.', plan.instructions, presentationKind(writing.kind) ? 'Create a presentation. Give each slide one clear point, a short title and concise content. Use a process diagram for a sequence or a worked comparison when useful. Distinguish illustrative examples from actual observations. Cite only sources you actually used and distinguish general knowledge from retrieved material.' : '', site ? 'Write about this particular subject only from the supplied description, identified photo, or a successful content read of a selected file. Name the source. If the material does not show the requested subject, ask for the missing detail. Never infer machine condition from a file name, a metric, or a generated illustration. Identify examples as examples.' : '', workingPreferences()].filter(Boolean).join('\n') : workingPreferences,
        ...(spokenNow ? { spoken: true } : {}),
      }, {
        proposalReplacements: strategy ? inputs => { additional.push(...inputs); } : undefined,
        savedDocument: writing && !writing.html && !revision && !site && !currentThread(factsBeforeAsk.threads??[])?.job &&
          !/\b(?:then|also|email|send|share|export|attach|download|documents|reports|presentation|slides|dashboard)\b/i.test(request)
          ? savedDocument : undefined,
        missingDocument: writing && !revision ? reply => {
          if (delivered() || [...steps.values()].some(s=>s.kind==='write' || s.status==='declined')) return false;
          if (onlyAsksToDraft(reply)) return true;
          if (/\?\s*$/.test(reply.trim()) || writingFromReply(reply,writing.subject)) return false;
          return /\b(?:i['’]ll|i will|let me|going to|preparing|ready|saved|created|attached|made|here['’]s|here is|done|drafted|put it up|written)\b/i.test(reply);
        } : undefined,
        invoke: (body, onText) => invokeColleague(body, onText, controller?.signal, writing ? 120000 : 45000),
        describe: name => { const c = capabilityByName(name); return c ? { kind: c.kind, title: c.title } : undefined; },
        run: async (call, confirmed) => {
          if ((programme || editingTrial) && (call.name!=='build_report'||reportNumber>0))
            return {ok:false,why:'Use build_report once for this private proposal. Leave decisions and assignments to the team.'};
          if (strategyDraft && (call.name !== 'build_report' || reportNumber > 0))
            return {ok:false,why:'Keep this a proposal. Use build_report for the A3 draft only.'};
          if (blank && (digital ? call.name!=='create_sheet' :
            call.name!=='build_report' || !scopedOutput(call,new Set<string>()) || (call.input as {from?:string})?.from))
            return {ok:false,why:'Use only '+(digital?'create_sheet':'build_report')+' to design a new blank form from this brief.'};
          if (digital && instrument) {
            if (['build_report','open_page','start_draft','make_record','add_to_factory_draft'].includes(call.name))
              return {ok:false,why:'Use create_sheet for this editable draft. Stay here.'};
            if (call.name==='create_sheet') {
              const gap = instrumentGap(instrument, draftLabels(call.input));
              if (gap) return {ok:false,why:gap};
            }
          }
          if ((writing || revision) && ['open_page','show_work','add_to_factory_draft','start_draft'].includes(call.name))
            return {ok:false,why:'Stay in the conversation and draft the document here with build_report. No setup is required.'};
          if (revision && (call.name === 'build_report' || call.name === 'patch_report')) {
            const input = call.input as {reportId?:string; sections?:unknown; op?:string} | undefined;
            if (input?.reportId && input.reportId !== revision.report.id)
              return {ok:false,why:'Edit only the open document ' + revision.report.id + '.'};
            if (input?.sections && input.op !== 'add')
              return {ok:false,why:'Use a section operation on the open document. Replace the named section or add new content explicitly.'};
            call = {...call, input:{...input,reportId:revision.report.id}};
          }
          const file = site && selectedRead(call, selected);
          const priorResult = (call.input as {from?:string} | null)?.from;
          if (site && priorResult && !briefOutputs.has(priorResult)) return {ok:false,why:'That earlier result was not selected for this brief.'};
          if (site && !file && call.name !== 'method_knowledge' && !scopedOutput(call,briefOutputs)) return {ok:false,why:'This site brief uses only its selected sources. Ask the person to identify any other material.'};
          if (site && call.name === 'build_report' && !basis()) return {ok:false,why:sourceQuestion(site.subject)};
          if (writing && !programme && call.name === 'build_report') {
            const data = call.input as {title?:string;reportId?:string;sections?:ReportSection[];section?:ReportSection} | null;
            if (instructions && data?.reportId) return {ok:false,why:'Create a separate draft from the discussion. Leave existing documents unchanged.'};
            if (data?.reportId && documentDesign(request,writing.kind).capture) return {ok:false,why:'Build the requested new form with its headings and blank grid.'};
            if (!data?.reportId) {
              const sections = data?.sections ?? (data?.section ? [data.section] : []);
              if (!Array.isArray(sections)) return {ok:false,why:'Supply the sections as a list.'};
              const fitted = fitDocumentSections(request, writing.kind, sections);
              const gap = fitted.gap || visualDraftGap(request,sections) || trainingDraftGap(request, sections) ||
                (instructions && discussionGap(instructions,fitted.sections,data?.title));
              if (gap) return {ok:false,why:gap};
              if (fitted.sections !== sections) {
                call = {...call, input:{...data, ...(data?.sections ? {sections:fitted.sections} : {section:fitted.sections[0]})}};
              }
            }
          }
          if (writing && presentationKind(writing.kind) && call.name === 'build_report') {
            call = { ...call, input: { ...(call.input as Record<string, unknown>), form: 'presentation' } };
          }
          const reportOperation = call.name === 'build_report' && originalRequest ? originalRequest.id + ':' + reportNumber : undefined;
          const actionOperation = call.name === 'assign_action' && originalRequest ? originalRequest.id + ':' + assignmentNumber : undefined;
          let r = await runCall({...turnContext(), reportOperation, actionOperation, ...(writing ? {documentPurpose:documentPurpose(writing.kind),documentBasis:basis() || 'General operational guidance.'} : {})},call,{confirmed});
          if (r.ok && call.name === 'build_report') {
            reportNumber++;
            const ref = r.refs.find(x=>x.kind==='convreport');
            if (writing) {
              const stored = await getStudy(cid);
              const report = stored && outputsOfConversation(stored).reports.find(x=>x.id===ref?.id.split('@')[0]);
              if (!report?.sections.length && !report?.programme) return {ok:false,why:'I couldn’t verify the saved document in this conversation.'};
              savedReportNames.add(report.title);
              setWords('Saved “'+report.title+'”.');
            } else if (ref) savedReportNames.add(ref.label);
          }
          if (r.ok && actionOperation) assignmentNumber++;
          if (r.ok && file && file.kind === 'record' && call.name === 'read_record') {
            const record = await getStudy(file.id);
            const fields = record?.facts.docValues;
            if (record && !record.deletedAt && typeof fields?.text === 'string' && fields.file === file.name) {
              const excerpt = fields.text.trim().slice(0,8000);
              if (excerpt) r = {...r, says:'Extract from “' + file.name + '”: ' + excerpt, data:{excerpt}};
            }
          }
          if (site && r.ok && (file || call.name === 'build_report' || call.name === 'make_chart')) {
            for (const ref of r.refs) if (['convreport','result','chart'].includes(ref.kind)) briefOutputs.add(ref.id.split('@')[0]);
          }
          if (file && hasSourceContent(call.name,r)) {
            sourcesUsed.add('Based on “' + file.name + '”, read for this guide.');
            requiredFiles.delete(file.id);
          }

          if (r.ok && !visualDismissed.current) {
            const target = r.show ?? ((call.name === 'make_record' || (hall && confirmed && call.name === 'write_document')) ? r.refs.find(x => x.kind === 'study') : undefined);
            /* a page she opens is shown — but never takes the room away from Conversation mode (the hall stays; its chip opens it) */
            if (target && !(workOpen && work?.kind === 'artifact' && target.kind === 'result') && !(hall && target.kind === 'page') && !(gallery && ['chart', 'result', 'convreport', 'study'].includes(target.kind))) showWork(target, { made: true, ...(r.says ? { says: r.says } : {}) });
            else if (hall && r.says && (call.name === 'start_draft' || call.name === 'create_sheet' || call.name === 'fill_draft' || call.name === 'adapt_draft')) setWorkSays(r.says);
          }
          /* the record a confirmed write made or wrote into is now said yes to — later fills of it go straight in (colleague/turnRules) */
          if (r.ok && confirmed) await noteConfirmed(cid, call, r);
          return r;
        },
        /* validated, allowed, its preview — and whether it goes in without a card (confirm once; Work within) — colleague/turnRules */
        prepare: (call): Promise<Prepared> => restricted || ((writing || revision) && call.name !== 'write_document') ? Promise.resolve({ok:false,title:'Write the guide',why:'This request authorises writing a document from the selected material.'}) : prepareCall(turnContext(), cid, call),
        jobInHand: async () => blank ? undefined : currentThread(factsOfConversation((await getStudy(cid)) as ToolStudy).threads ?? [])?.job,
        approveJobWrites: () => approveJobWrites(cid),
        confirm: async step => {
          const jobGoal = (await currentThread(factsOfConversation((await getStudy(cid)) as ToolStudy).threads ?? [])?.job)?.goal ?? '';
          return new Promise<boolean>(res => {
            waits.current.set(step.call.id, res);
            setWaitTick(n => n + 1);
            /* HANDS-FREE: with Conversation on, the card is said out loud, ending "Shall I do it?", and the microphone opens
               for the answer — matched in code on a strict list of whole phrases, never by the model */
            if (!voiceRef.current.talkOn) return;
            const destination = step.call.input as {lineId?:string;projectId?:string} | undefined;
            draftCard.current = step.call.name === 'write_document' && !step.batch && !destination?.lineId && !destination?.projectId ? step.call.id : null;
            hearFor.current = step.call.id;
            const before = spokenNow ? forSpeech(wordsRef.current).slice(vUpTo) : unspoken(wordsRef.current, spokenSoFar.current);
            spokenSoFar.current = wordsRef.current;
            vUpTo = forSpeech(wordsRef.current).length;
            const prompt = step.call.name === JOB_WRITES_BATCH && step.batch?.items.length
              ? jobBatchCardPrompt(before, jobGoal, step.batch.items)
              : cardPrompt(before, { title: step.title, name: step.call.name, ...(step.preview ? { preview: step.preview } : {}) });
            if (voiceRef.current.speakOn && canSpeak()) speak(prompt, reopen);
            else reopen(true);
          });
        },
        onStep: async (step: Step) => {
          const by = saidFor.current.get(step.call.id);
          await recordStep(cid, rid, steps, step, by);
        },
        onWords: (w, removedProgress) => {
          if (strategy || writing || (site && !basis())) return;
          if (spokenNow && removedProgress) vUpTo = afterProgress(removedProgress, vUpTo);
          setWords(w);
          vFeed(w, false);
        },
        stopped: () => stopAsk.current || !aiModeOn(),
      });
      if (site && !basis() && end.ok && !end.stopped) { await needSource(); return; }
      if (end.ok) {
        /* A TREND IS A PICTURE (colleague/autoChart): the turn worked out a series over time, or a graph was asked for, and Luna drew
           nothing — the app draws it from that result through make_chart itself, shown on this turn; no second answer is asked for */
        if (writing && !strategyDraft && !programme && !end.stopped && !stopAsk.current && !delivered()) {
          const draft = writingFromReply(end.reply, writing.subject + ' ' + writing.kind);
          if (draft && presentationKind(writing.kind)) draft.form = 'presentation';
          const fitted = draft && fitDocumentSections(request,writing.kind,draft.sections);
          if (draft && fitted && !fitted.gap && !visualDraftGap(request,draft.sections) && !trainingDraftGap(request,draft.sections) && !(instructions && discussionGap(instructions,fitted.sections,draft.title))) {
            draft.sections = fitted.sections.map((section,i) => ({...draft.sections[i],heading:section.heading ?? draft.sections[i].heading,text:section.text}));
            const written = await writeDocumentDraft({ ...ctx(), conversationId: cid, documentPurpose:documentPurpose(writing.kind), documentBasis:basis() || 'General operational guidance.' }, draft);
            await recordStep(cid, rid, steps, written.step);
            if (!writing.html && shownNow.current && deskWide() && !visualDismissed.current) showWork(written.ref, { made: true });
          }
        }
        if (!end.stopped && !stopAsk.current && !conversationRoom?.length) {
          observeMethodUse(session?.user.id, request, { id: rid, at, kind: 'reply', used: [...steps.values()] });
        }
        const discovery = asksWhichLoss(request);
        let offerGraph = false;
        try {
          /* not drawn unasked: offered — and "yes please" is then answered by the app itself (answeredInCode) */
          if (!discovery && !end.stopped) offerGraph = (await drawWhatWasAsked(ctx(), cid, rid, steps, request)).offer;
        } catch (e) { console.warn('the chart could not be drawn by itself', e); }
        /* WHO IS IN THE ROOM (PEOPLE IN THE ROOM, tools/colleague/colleagueAssist): the reply said it changed — kept on this
           conversation and told back with every turn */
        if (end.room) { const room = end.room; await patchStudy(cid, cur => ({ facts: { ...cur.facts, room, ...(room.length ? { previousMeetingRoom: room } : {}) } })); }
        /* the job as it stood when she finished — kept on the answer when this turn planned or moved it */
        const savedConversation = (await getStudy(cid)) as ToolStudy;
        const lossChoices = discovery && !end.stopped ? recordedLossChoices([...steps.values()], outputsOfConversation(savedConversation).results) : [];
        const jobNow = currentThread(factsOfConversation(savedConversation).threads ?? [])?.job;
        const jobKept = jobNow && (jobNow.startedAt >= at || jobNow.steps.some(x => (x.at ?? 0) >= at)) ? jobNow : undefined;
        const offeringPresent = offerGraph && presentOffer(request);
        const dashboardRef=[...steps.values()].reverse().find(s=>(s.name==='save_dashboard' || s.name==='compose_dashboard') && s.status==='done')?.refs.find(ref=>ref.kind==='artifact');
        const confirmed = writing && !end.stopped && !revision && !writing.html && !end.capped &&
          /\b(?:i['’]ll|i will|let me|going to|shall i)\b/i.test(end.reply) ? savedDocument() : undefined;
        const replyWords = confirmed || presentLead(end.reply, offeringPresent);
        await changeTurn(patchStudy, cid, rid, t => {
          const { answering: _a, why: _w, ...rest } = t; void _a; void _w;
          const suggestions = strategyDraft || programme ? [] : discovery ? lossChoices.map(c => c.label) : offerGraph
            ? (offeringPresent ? [...PRESENT_CHIPS] : [GRAPH_OFFER, ...end.suggestions.filter(x => !/graph|chart/i.test(x))].slice(0, 3))
            : end.suggestions;
          return { ...rest, ...(dashboardRef ? {artifactId:dashboardRef.id} : {}), ...(lossChoices.length ? { lossChoices } : {}), ...(jobKept ? { job: jobKept } : {}), text: replyWords || 'Done.', ...(suggestions.length ? { suggestions } : {}), ...(end.unsure.length ? { unsure: end.unsure } : {}), ...(end.checked ? { checked: end.checked } : {}), ...(end.model ? { model: end.model } : {}), timing: end.timing };
        });
        // Commit the stored turn to this view before finally clears the live
        // words. A background data-change notification can arrive later.
        const storedReplyStudy = sid.current === cid ? await reload() : undefined;
        let dashboardSaid = '';
        if (revision?.html && [...steps.values()].some(step => step.status === 'done' && step.refs.some(ref =>
          ref.kind === 'convreport' && ref.id.split('@')[0] === revision.report.id))) {
          dashboardSaid = await exportDocument(cid, { reportId: revision.report.id });
        } else if (!dashboardRef && !end.stopped && !stopAsk.current && writing?.html) {
          const hasDocument = [...steps.values()].some(step => step.status === 'done' && step.refs.some(r => r.kind === 'convreport'));
          if (hasDocument) dashboardSaid = await exportDocument(cid, { turnId: rid });
          else if (!end.reply.trim().endsWith('?')) {
            dashboardSaid = 'There is no saved document from this reply to export as HTML.';
            await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: dashboardSaid, byCode: true });
          }
        } else if (!dashboardRef && !end.stopped && !stopAsk.current && dashboardAsked(request)) {
          try {
            const saved = await dashboardFromChat(cid, rid);
            let trackingLive = !!saved?.artifact.tracking;
            if (saved && wantsLiveTracking(request) && saved.artifact.recipe && !trackingLive) {
              try {
                await refreshDashboard(ctx(), cid, saved.artifact.id, true);
                trackingLive = true;
                dashboardSaid = `I saved “${saved.artifact.title}” in Artifacts and turned tracking on. The figures come from the connected data. I’ll refresh them while the dashboard is open.`;
              } catch (e) {
                dashboardSaid = savedDashboardWords(saved) + (e instanceof DashboardLinkNeeded ? ' ' + e.message : '');
              }
            } else dashboardSaid = saved ? savedDashboardWords(saved) : 'There were no chart or report results to save as an HTML dashboard.';
            await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: dashboardSaid, byCode: true, ...(saved ? { artifactId: saved.artifact.id, trackingOffer: !!saved.artifact.recipe && !trackingLive } : {}) });
            if (saved && shownNow.current && !visualDismissed.current) showWork(artifactRef(saved.artifact.id, saved.artifact.title), { made: true });
          } catch (error) {
            dashboardSaid = error instanceof MissingVisualEvidence ? error.message : 'I couldn’t save the HTML dashboard. You can try again from the visuals.';
            await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: dashboardSaid, byCode: true });
          }
        } else if (!end.stopped && shownNow.current && !stopAsk.current && !visualDismissed.current) {
          const record = storedReplyStudy;
          const finished = record && turnsOfConversation(factsOfConversation(record)).find(t => t.id === rid);
          if (record && finished) {
            const o = outputsOfConversation(record);
            const visual = visualsOf(finished, request, { results: new Map(o.results.map(r => [r.id, r])), charts: new Map(o.charts.map(c => [c.id, c])), reports: o.reports });
            const count = visual.charts.length + visual.reports.length + visual.forms.length;
            if ((count > 1 || (gallery && count)) && !(workOpen && work?.kind === 'artifact' && !gallery)) showWork(galleryRef(rid, count === 1 ? 'Visual' : 'Visuals'), { made: true });
          }
        }
        const finishedWords = [replyWords, dashboardSaid].filter(Boolean).join(' ');
        if (hall && finishedWords.trim()) setHallGlass(finishedWords.trim());
        /* the reply said out loud — what was not said already before a card — and, in Conversation, the microphone after.
           INTERRUPTED part-way: the rest is written, never said — the microphone is already open for what the person says next */
        if (spokenNow && voiceOn.current && speechCut.current) {
          /* nothing more is said */
        } else if (spokenNow && voiceOn.current) {
          const n = nextChunks(finishedWords, vUpTo, true);
          if (queueActive()) { for (const c of n.chunks) { queuePush(c); setSaying(c); } queueClose(); }
          else if (n.chunks.length) { vMove({ type: 'reply-words' }); const all = n.chunks.join(' '); setSaying(all); speak(all, vDone); }
          else { vMove({ type: 'answered-silently' }); reopen(true); }
        } else if (!speechCut.current) {
          const rest = unspoken(finishedWords, spokenSoFar.current);
          if (voiceRef.current.speakOn && rest) speak(rest, reopen);
          else if (voiceRef.current.speakOn && end.reply) reopen(true);
        }
      } else {
        await changeTurn(patchStudy, cid, rid, t => ({ ...t, ...(end.reply ? { text: end.reply } : {}), answering: end.offline ? 'waiting' : 'failed', why: interruptedMessage(end.why), timing: end.timing }));
        if (spokenNow && voiceOn.current && !speechCut.current) { vMove({ type: 'trouble', fatal: false }); setVNote(end.why); speak(savedReportNames.size ? interruptedMessage(end.why) : end.offline ? 'No signal — I will answer when it is back.' : 'I couldn’t finish that reply. Your words are still here. You can retry from the chat.', () => { vMove({ type: 'recovered' }); reopen(true); }); }
      }
    } catch (e) {
      console.warn('AI Mode could not ask', e);
      if (spokenNow && voiceOn.current && !speechCut.current) {
        vMove({type:'trouble',fatal:false});
        speak(interruptedMessage('I couldn’t finish that reply. Your words are still here.'), () => {
          vMove({type:'recovered'}); reopen(true);
        });
      }
      await changeTurn(patchStudy, cid, rid, t => ({ ...t, answering: 'failed', why: interruptedMessage('Luna could not answer just now — ask again. What you said is kept.') }));
    } finally {
      for (const [, res] of waits.current) res(false);
      waits.current.clear();
      draftCard.current = null;
      hearFor.current = null;
      activeRequest.current = null;
      setAsking(null); setWords(''); setStopping(false);
    }
  };
  /** Cancel the active request immediately, including text chat. Decline outstanding cards. */
  const stopNow = () => {
    if (!asking || stopAsk.current) return;
    stopAsk.current = true; setStopping(true);
    activeRequest.current?.abort();
    for (const [, res] of waits.current) res(false);
    waits.current.clear(); draftCard.current = null; hearFor.current = null;
    cutSpeech();
    setWaitTick(n => n + 1);
  };
  takeFloor.current = () => {
    if (!activeRequest.current || activeRequest.current.signal.aborted) return;
    stopNow();
  };
  /** A card answered — by a tap, or by the words said back (`said`, shown on the card as "Said: …"). */
  const answerCard = (callId: string, yes: boolean, said?: string) => {
    const res = waits.current.get(callId);
    if (!res) return;
    waits.current.delete(callId);
    if (draftCard.current === callId) draftCard.current = null;
    if (hearFor.current === callId) hearFor.current = null;
    /* answered while the card was still being said: the rest is cut short, and nothing opens after it */
    stopSpeaking();
    /* kept for the step's next telling (done, declined or failed), which writes it onto the card */
    if (said) saidFor.current.set(callId, said);
    setWaitTick(n => n + 1);
    res(yes);
  };
  const onMaker = (turnId: string, yes: boolean) => {
    const cid = sid.current;
    if (cid) void answerMakerRate({ ...ctx(), conversationId: cid }, turnId, yes);
  };

  /* ANSWERED IN CODE (12 November, docs/AI-COST.md step 0): while stops are timed, words that are exactly a tap said out loud — the
     line's own machine and a reason, "running again", "undo that" — run the same capability Luna would have asked for, and its own
     sentence is the answer. Nothing is sent to the AI service. Anything else, or a capability that refuses, goes to Luna as before. */
  /* WHAT THE APP ANSWERED ITSELF (walk report, hand over): kept as her reply, shown beside on a desk, and said when the person is talking */
  const [receipt,setReceipt]=useState<{owner:string;client:string;key:string;cid:string;words:string}>();
  const saidByCode = async (cid: string, wr: { words: string; greeting?:boolean; walkOrigin?:ColleagueTurn['walkOrigin']; walkAdvice?:boolean; walkPhotoId?:string; documentPlace?:string; trial?: TrialReading; artifact?: { id: string; title: string } }, spokenNow: boolean, started?:number) => {
    const ms = started === undefined ? undefined : Math.max(0,Math.round(performance.now()-started));
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: wr.words, ...(wr.walkOrigin?{walkOrigin:wr.walkOrigin}:{byCode:true}), ...(wr.walkPhotoId?{walkPhotoId:wr.walkPhotoId}:{}), ...(wr.walkAdvice?{walkAdvice:true}:{}), ...(ms !== undefined ? {timing:{firstTextMs:ms,completeMs:ms,rounds:wr.walkOrigin?1:0}} : {}), ...(wr.documentPlace ? {documentPlace:wr.documentPlace} : {}), ...(wr.trial ? { trial:wr.trial } : {}), ...(wr.artifact ? { artifactId: wr.artifact.id } : {}) } as ColleagueTurn);
    if (wr.artifact && shownNow.current && deskWide()) showWork(artifactRef(wr.artifact.id, wr.artifact.title), { made: true });
    if (hall) setHallGlass(wr.words);
    if (canSpeak() && (voiceOn.current || spokenNow)) {
      cutSpeech();
      if (voiceOn.current) { vMove({ type: 'reply-words' }); setSaying(wr.words); }
      const read = wr.greeting ? speakGreeting : speak;
      read(wr.words, finished => { if (!voiceOn.current) return; if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
    }
  };
  const playImmediate = (immediate: string, spokenNow: boolean, read: typeof speak) => {
    if (hall) setHallGlass(immediate);
    if (spokenNow && voiceOn.current) {
      vMove({ type: 'reply-words' }); setSaying(immediate);
      read(immediate, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
    } else if (voiceRef.current.speakOn) read(immediate, reopen);
  };
  const answeredInCode = async (cid: string, text: string, prepared: PreparedWork, spokenNow = false, sourceTurn?: string, resultIds?: string[]): Promise<boolean> => {
    /* THE REPORT HANDED OVER (10 December, colleague/handOver): "hand it over", "give me the PDF", "export as Word" — in a walk, or in any
       conversation that holds a report; the file made and put in the person's hands. Anything else goes on as before. */
    const started = performance.now();
    const directed = !takingDownRef.current || /^luna\b/i.test(text);
    if (directed && !waits.current.size) {
      const filing=filingRequest(text);
      if(filing){
        const focus=workOpen && (work?.kind==='artifact'||work?.kind==='convreport')?work.id:undefined;
        const owner=session?.user.id||'';
        let result:{client:string;key:string}|undefined;
        const words=await fileFromChat(filing,owner,cid,focus,(client,key)=>{result={client,key};});
        setReceipt(result?{...result,owner,cid,words}:undefined);
        await saidByCode(cid,{words},spokenNow,started);
        return true;
      }
      if (meetingOpener(text)) {
        await saidByCode(cid, { words: 'I’m ready. What’s first?', greeting:true }, spokenNow, started);
        return true;
      }
      const place = documentPlace(text);
      if (place) {
        await saidByCode(cid, {words:'What should the document help the team at '+place+' do?',documentPlace:place},spokenNow,started);
        return true;
      }
      text = prepared.text;
    }
    if (directed && turns.some(t=>t.trial)) {
      const source=await getStudy(cid);
      const history=source && turnsOfConversation(factsOfConversation(source));
      const prior=history?.slice().reverse().find(t=>!t.struck && t.kind==='reply' && !t.answering);
      if(history && prior?.trial && !unansweredTurns(history).some(t=>t.kind==='photo')){
        const next=followTrial(text,prior.trial,await artifactsInHand({...ctx(),conversationId:cid},folderId),history);
        if(next){await saidByCode(cid,next,spokenNow,started);return true;}
      }
    }
    const change = directed && studyChange(text);
    if (change) {
      const source = await getStudy(cid);
      const turns = source && turnsOfConversation(factsOfConversation(source)).filter(t => !t.struck);
      const last = turns?.slice().reverse().find(t => t.kind === 'typed' || t.kind === 'said');
      const prior = turns?.slice().reverse().find(t => t.kind === 'reply' && !t.answering);
      const target = workOpen ? (work?.kind === 'artifact' ? work.id : undefined) : prior?.artifactId;
      if (target && last) {
        const allowed = await artifactsInHand({...ctx(),conversationId:cid},folderId);
        const sheet = allowed.find(a => a.id === target && a.conversationId === cid && a.format === 'observation-sheet');
        if (sheet) {
          await saidByCode(cid, await reviseObservationSheet(sheet,change,last.id), spokenNow, started);
          return true;
        }
      }
    }
    const creation = prepared.plan;
    const resumed = directed && !waits.current.size && study && study.id===cid
      ? unfinishedStudy(text,turns,draftsOf(study)) : undefined;
    if (resumed==='choose') {
      await saidByCode(cid,{words:'There are several drafts here. Which sheet should I make? Tell me its title.'},spokenNow,started);
      return true;
    }
    const floorSheet = directed && (resumed || creation.study);
    if (floorSheet) {
      const source = await getStudy(cid);
      const last = source && [...turnsOfConversation(factsOfConversation(source))].reverse().find(t => !t.struck && t.kind !== 'reply');
      if (last) {
        const { keepObservationSheet, sheetTitle, observationHtml } = await import('../colleague/observationSheet');
        const prior = resumed && (await artifactsInHand({...ctx(),conversationId:cid},folderId)).find(a=>
          a.conversationId===cid && a.format==='observation-sheet' && a.title===sheetTitle(floorSheet) &&
          a.html === observationHtml(floorSheet));
        const artifact = prior || await keepObservationSheet(cid, last.id, floorSheet).catch(() => undefined);
        if (!artifact) {
          await saidByCode(cid, {words:'I couldn’t verify that the sheet was saved. Check Artifacts before trying again.'}, spokenNow, started);
          return true;
        }
        await saidByCode(cid, { words: (prior ? 'Here’s “' : 'I’ve made “')+artifact.title+'”. '+studyDescription(floorSheet), artifact }, spokenNow, started);
        return true;
      }
    }
    if (handOverIntent(text)) {
      const handed = await handOverTurn(cid, text, Date.now());
      if (handed) { await saidByCode(cid, handed, spokenNow, started); return true; }
    }
    /* A note keeps the line. She works only when addressed, or when the line asks for a document. */
    const readStudy = turnStudy(cid);
    const noted = factsOfConversation((await readStudy()) ?? { facts: {} });
    if (isNote(noted) || startsNote(text)) {
      if (startsNote(text) && !isNote(noted)) await patchStudy(cid, cur => ({ facts: { ...cur.facts, note: true } as ToolStudy['facts'] }));
      /* THE WALK BUILT INTO A REPORT (10 December, colleague/walkReport): asked, confirmed, built as the walk goes, finished at its end */
      if (isNote(noted) || takingDownRef.current) {
        if(startPartner(text)){
          walkModeRef.current='replying';setWalkMode('replying');
          await patchStudy(cid,cur=>({facts:{...cur.facts,liveWalk:'replying',noteOrigin:'walk'} as ToolStudy['facts']}));
        }
        const wr = await walkReportTurn(cid, text, Date.now(),session?.user.id);
        if (wr) { await saidByCode(cid, wr, spokenNow, started); return true; }
      }
      if ((isNote(noted) || takingDownRef.current) && await finishWalkRef.current(cid, text)) {
        if (recordsRoom(text)) beginRoomRef.current();
        else if (stopsRoom(text)) void stopRoomRef.current();
        return true;
      }
      if (noteKeeps(text, todayISO())) {
        if (/^(?:not now|leave it)$/i.test(text.trim())) {
          const declined = await takePhotoDocumentTurn(cid, text, { ...ctx(), conversationId: cid }, undefined, readStudy);
          if (declined) {
            await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: declined.words, byCode: true } as ColleagueTurn);
            if (hall) setHallGlass(declined.words);
            if (spokenNow && voiceOn.current) {
              vMove({ type: 'reply-words' }); setSaying(declined.words);
              speak(declined.words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
            }
            return true;
          }
        }
        if (recordsRoom(text)) beginRoomRef.current();
        else if (stopsRoom(text)) void stopRoomRef.current();
        const offered = placeOffer(text);
        if (offered && !placeAlready((noted as { position?: WalkStop }).position, offered)) setPlaceAsk(offered);
        if (voiceOn.current) { vMove({ type: 'answered-silently' }); reopen(true); }
        return true;
      }
      if (wantsDocument(text)) return false;
    }
    if (waits.current.size) return false;
    const speakReply = (words: string) => {
      if (spokenNow && voiceOn.current) {
        vMove({ type: 'reply-words' }); setSaying(words);
        speak(words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
      } else if (voiceRef.current.speakOn) speak(words, reopen);
    };
    /* ABOUT THE WORKBOOK'S FIRST LOOK (colleague/lookAsk): "make this a pack", "start with “Sheet”", "the headings are on row 5",
       "column M is the result" — each the whole of what was said, run through the same capability Luna would call, no AI asked */
    const attached = (noted as { workbooks?: ColleagueWorkbook[] }).workbooks ?? [];
    if (attached.length) {
      const turns = turnsOfConversation(noted);
      const { lookAsked } = await import('../colleague/lookAsk');
      const ask = unansweredTurns(turns).length === 1 && !turns.some(t => t.kind === 'reply' && t.answering) ? lookAsked(text) : null;
      const had = attached.filter(w => w.status === 'ready' || w.status === 'partial').length;
      if (ask && had === 1) {
        const call = { id: uid(), name: ask.name, input: ask.input } as CapCall;
        const r = await runCall({ ...ctx(), conversationId: cid }, call, { confirmed: false });
        if (r.ok) {
          if (r.show) showWork(r.show);
          const pack = ask.name === 'workbook_pack';
          const profile = r.data as {purpose?: string; purposeIdentified?: boolean} | undefined;
          if (ask.name === 'workbook_profile' && !profile?.purposeIdentified) return false;
          const purpose = ask.name === 'workbook_profile' ? profile?.purpose : undefined;
          const words = purpose ?? (pack ? `Here is the pack — ${r.refs?.[0]?.label ?? 'the first look'}. Download it as a PDF or as slides from its card; say what to add or take out.` : r.says);
          const sug = pack ? [] : ((r.data as { suggestions?: string[]; look?: boolean } | undefined)?.look ? [(await import('../lib/workbook/lookPack')).PACK_OFFER, ...((r.data as { suggestions?: string[] }).suggestions ?? [])] : []);
          await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true, ...(sug.length ? { suggestions: sug } : {}),
            used: [usedOf({ call, title: purpose ? 'Explain the workbook' : pack ? 'Make the pack from the first look' : 'Read the workbook the way they say', kind: purpose ? 'read' : 'local', status: 'done', says: r.says, refs: r.refs ?? [], input: ask.input })] } as ColleagueTurn);
          if (purpose) speakReply(words);
          return true;
        }
      }
    }
    if (discussionOnly(text)) return false;
    const designEdit = (workOpen || fromDashboardShelf) && work?.kind === 'artifact' && savedArtifact?.recipe && dashboardEdit(text);
    if (designEdit && work) {
      const {editDashboardDesign} = await import('../colleague/dashboardTracking');
      let reply: string;
      let savedId:string|undefined;
      setWorkSays('Updating the dashboard…');
      try {
        const saved=await editDashboardDesign(ctx(),cid,work.id,text,designEdit,drilled.current?.artifact === work.id ? drilled.current.result : undefined);
        savedId=saved.id;
        const filter=designEdit.column;
        if(designEdit.undoPages) reply='Restored the previous page layout using the current data.';
        else if(designEdit.board) {
          const edit=designEdit.board;
          reply=edit.op==='remove' ? 'Removed the '+edit.page+' page. Its figures are available in their subject views.' :
            edit.op==='rename' ? 'Renamed '+edit.page+' to '+edit.subject+'.' :
            edit.op==='layout' ? 'Applied the '+edit.subject+' layout to '+edit.page+'.' :
            edit.op==='diagram' ? 'Added the process diagram to '+edit.page+'.' :
            edit.op==='create' ? 'The '+edit.page+' page is ready.' : (edit.op==='film' ? 'Added the film to ' : 'Moved the result and its linked figures to ')+edit.page+'.';
        } else if(!filter) reply='I updated this dashboard and kept your view.';
        else if(filter.remove) reply='Removed the '+filter.field+' filter.';
        else if(filter.range) reply='Showing '+filter.field+' from '+filter.range[0]+' to '+filter.range[1]+' on this dashboard.';
        else if(filter.value) reply='Showing '+filter.field+' = '+filter.value+' on this dashboard.';
        else reply='The '+filter.field+' filter is ready on this dashboard.';
        if(filter?.selected) reply+=' It applies only to the selected figure.';
      } catch (error) { reply = error instanceof Error ? error.message : 'The dashboard could not be changed.'; }
      finally { setWorkSays(''); }
      await appendTurn(patchStudy,cid,{id:uid(),at:Date.now(),who:WHO,kind:'reply',text:reply,byCode:true,...(savedId ? {artifactId:savedId} : {})});
      if (hall) setHallGlass(reply);
      if (spokenNow && voiceOn.current) {vMove({type:'reply-words'}); setSaying(reply); speak(reply,finished => { if (finished) reopen(true, () => vMove({type:'speak-end'})); else vMove({type:'speak-end'}); });}
      return true;
    }
    if ((workOpen || fromDashboardShelf) && savedArtifact?.recipe && multiPageEdit(text)) return false;
    const photo = await takePhotoDocumentTurn(cid, text, { ...ctx(), conversationId: cid }, undefined, readStudy);
    if (photo) {
      await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: photo.words, byCode: photo.byCode, ...(photo.suggestions.length ? { suggestions: photo.suggestions } : {}), ...(photo.photoReading ? { photoReading: true } : {}), ...(photo.artifact ? { artifactId: photo.artifact.id } : {}) } as ColleagueTurn);
      if (photo.artifact && shownNow.current) showWork(artifactRef(photo.artifact.id, photo.artifact.title), { made: true });
      if (hall) setHallGlass(photo.words);
      if (spokenNow && voiceOn.current) {
        vMove({ type: 'reply-words' }); setSaying(photo.words);
        speak(photo.words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
      } else if (voiceRef.current.speakOn) speak(photo.words, reopen);
      return true;
    }
    if (/^(?:please )?(?:(?:show|give|run|make)(?: me)? (?:the |a |my )?)?(?:immediate )?loss report[.!?]?$/i.test(text.trim()) && wbList.filter(w => w.status === 'ready' || w.status === 'partial').length === 1) {
      const { pick } = await import('../capabilities/workbook');
      const c = { ...ctx(), conversationId: cid };
      const file = await pick(c);
      if (file.ok) {
        const words = await speakReady(c, [{ ...file.w, lineId: cur?.scope.lineId, client: study ? customerOfChat(study) : undefined }]);
        speakReply(words);
        return true;
      }
    }
    if (await speakColumn({ ...ctx(), conversationId: cid }, text, speakReply, turnsOfConversation(noted))) return true;
    if (await speakMakerRate({ ...ctx(), conversationId: cid }, text, readStudy)) return true;
    if (presentWholePack(text)) {
      const conversation = await getStudy(cid);
      const pack = conversation && outputsOfConversation(conversation).reports.filter(r => r.delivery === 'pack').sort((a, b) => b.updated - a.updated)[0];
      if (pack) {
        await setSessionFocus(patchStudy, cid, { reportId: pack.id, version: pack.version });
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: 'Opening “' + pack.title + '”.', byCode: true });
        nav('/ai/present?c=' + encodeURIComponent(cid) + '&reportId=' + encodeURIComponent(pack.id));
        return true;
      }
    }
    const film = creation.film;
    const selectedWork = workOpen ? work : returnedChart.current?.cid === cid ? returnedChart.current.work : undefined;
    returnedChart.current = undefined;
    if (film) {
      let lessonRef:string|undefined;
      const byReference=film.ofThis&&!film.subject&&!film.oneChart;
      const reply=sourceTurn?turns.find(t=>!t.struck&&t.id===sourceTurn):undefined;
      const refs=reply?.used?.filter(step=>step.status==='done').flatMap(step=>step.refs)??[];
      const fromReport=sourceTurn?refs.some(r=>r.kind==='convreport')&&!refs.some(r=>r.kind==='chart'||r.kind==='result')
        :selectedWork?.kind==='convreport';
      if(film.document||(byReference&&fromReport)){
        const {selectLesson}=await import('../colleague/documentFilm');
        const current=await getStudy(cid);
        const open=selectedWork?.kind==='artifact'?(await artifactsInHand({...ctx(),conversationId:cid},folderId))
          .find(a=>a.id===selectedWork.id&&a.conversationId===cid&&!a.format&&!a.recipe):undefined;
        const selection=sourceTurn?refs.filter(r=>r.kind==='convreport').map(r=>r.id)
          :selectedWork?.kind==='convreport'?[selectedWork.id]
          :selectedWork?(open?[open.reportId+'@'+open.reportVersion]:[]):undefined;
        const chosen=current&&!current.deletedAt&&selectLesson(outputsOfConversation(current).reports,selection);
        if(!chosen){
          await saidByCode(cid,{words:'Which document should I use? Open its current edition in this chat.'},spokenNow,started);
          return true;
        }
        lessonRef=chosen.id+'@'+chosen.version;
      }
      const selected = lessonRef||!film.ofThis ? {} : sourceTurn ? { turnId: sourceTurn }
        : selectedWork?.kind === 'chart' && !film.subject ? { chartId: selectedWork.id }
        : selectedWork?.kind === 'visuals' ? { turnId: selectedWork.id } : {};
      const call = { id: uid(), name: 'make_media', input: {
        ...(lessonRef?{report:lessonRef}:{}),
        ...(!lessonRef&&film.ofThis ? { of: film.oneChart ? 'chart' : 'this' } : {}), ...selected,
        ...(film.subject ? { subject: film.subject } : {}),
      } } as CapCall;
      const cap = capabilityByName('make_media');
      const r = await runCall({ ...ctx(), conversationId: cid }, call, { confirmed: false });
      const words = r.ok ? r.says : r.why;
      const kept = r.ok && r.data && typeof r.data === 'object' && 'blobKey' in r.data ? r.data as KeptMedia : null;
      const libraryFilm = r.ok && r.data && typeof r.data === 'object' && 'about' in r.data && !('blobKey' in r.data) ? r.data as { id: string; title: string; about: string } : null;
      if (kept) setLibraryClip(kept);
      if (libraryFilm) setLibraryClip({ id: libraryFilm.id, kind: 'video', title: libraryFilm.title, about: libraryFilm.about, blobKey: '', mime: 'video/mp4', at: 0 });
      await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true, ...(r.ok && r.show?.kind === 'artifact' ? { artifactId: r.show.id } : {}),
        ...(r.ok ? { used: [usedOf({ call, title: cap?.title ?? 'Make a film or an animation', kind: 'local', status: 'done', says: r.says, refs: r.refs ?? [], input: call.input as Record<string, unknown> })] } : {}) });
      if (r.ok && r.show?.kind === 'artifact' && shownNow.current) showWork(artifactRef(r.show.id, r.show.label), { made: true });
      if (hall) setHallGlass(words);
      if (spokenNow && voiceOn.current) {
        vMove({ type: 'reply-words' }); setSaying(words);
        speak(words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
      }
      return true;
    }
    const previous = turns.filter(t => !t.struck).slice(-1)[0];
    const recap = handoverRequest(text, previous?.kind === 'reply' && (previous.text === actionScopeQuestion ? 'actions' : previous.text === handoverScopeQuestion));
    if (recap) {
      const fresh = await getStudy(cid);
      const scope = fresh && currentThread(factsOfConversation(fresh).threads ?? [])?.scope;
      const threadScope = scope ?? cur?.scope ?? {};
      const pageLine = pageLineId;
      const pageProject = pageProjectId;
      const handoverScope = recap.kind === 'line' && !recap.line && pageLine
        ? { lineId: pageLine }
        : recap.kind === 'project' && !recap.project && pageProject
          ? { projectId: pageProject }
          : threadScope;
      const result = await savedHandover({...ctx(), conversationId:cid}, handoverScope, recap)
        .catch(() => ({words:'I couldn’t read the saved records just now. Please try the handover again.', refs:[]}));
      if ('unrecognised' in result && result.unrecognised) return false;
      await appendTurn(patchStudy, cid, {id:uid(), at:Date.now(), who:WHO, kind:'reply', text:result.words, byCode:true,
        ...(result.refs.length ? {used:[{at:Date.now(), callId:uid(), name:'saved_handover', title:recap.actionsOnly ? 'Open actions' : 'Saved records', kind:'read', status:'done', says:result.words, refs:result.refs}]} : {})});
      if (hall) setHallGlass(result.words);
      if (spokenNow && voiceOn.current) {
        vMove({type:'reply-words'}); setSaying(result.words);
        speak(result.words, finished => { if (finished) reopen(true, () => vMove({type:'speak-end'})); else vMove({type:'speak-end'}); });
      } else if (voiceRef.current.speakOn) speak(result.words, reopen);
      return true;
    }
    const actFirst = conversationAct(text, todayISO());
    const docIntent = actFirst ? undefined : creation.conversion;
    /* FIRST WORDS AT ONCE (26 November): a hello, thanks or goodbye is answered here — no gateway, no files, no Today.
       A training / SOP / last-upload ask is work, never swallowed as chit-chat (27 November). */
    const conversationFacts = factsOfConversation((await readStudy()) ?? { facts: {} });
    const room = checkIn ? [] : conversationFacts.room;
    if (!room?.length) learnFromMethodFeedback(session?.user.id, text, turnsOfConversation(conversationFacts).slice(0, -1));
    const hello = !docIntent && !writingRequest(text) ? helloSaid(text, { spoken:spokenNow, name: greetName(email, chosenName), hour: new Date().getHours(), room, job: currentThread(conversationFacts.threads ?? [])?.job }) : null;
    const attendance = checkIn ? attendanceReply(text, returningRoom) : undefined;
    if (attendance) await patchStudy(cid, cur => ({ facts: { ...cur.facts, room: attendance.room, previousMeetingRoom: returningRoom } }));
    const opening = spokenNow && !docIntent && !checkIn ? voiceOpening(text) : undefined;
    const immediate = attendance?.words ?? opening ?? hello;
    if (immediate) {
      const read = !attendance && (opening || fastChatKind(text)) ? speakGreeting : speak;
      const ms = Math.max(0,Math.round(performance.now()-started));
      await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: immediate, byCode: true, timing: { firstTextMs: ms, completeMs: ms, rounds: 0 } } as ColleagueTurn);
      playImmediate(immediate, spokenNow, read);
      return true;
    }
    const edition = directed && !waits.current.size ? creation.edition : undefined;
    if (docIntent || edition) {
      const speakDoc = (words: string) => {
        if (hall) setHallGlass(words);
        if (spokenNow && voiceOn.current) {
          vMove({ type: 'reply-words' }); setSaying(words);
          speak(words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
        } else if (voiceRef.current.speakOn) speak(words, reopen);
      };
      const replyDoc = async (words: string, extra?: Partial<ColleagueTurn>) => {
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true, ...extra } as ColleagueTurn);
        speakDoc(words);
      };
      let selectedReport: string | undefined;
      const replaceFormat = docIntent?.kind === 'follow-up' && creation.convertedFormat === 'presentation' && /\binstead\b/i.test(text);
      if (edition || replaceFormat) {
        const current = await getStudy(cid);
        const reports = current ? outputsOfConversation(current).reports : [];
        const activeHtml = !sourceTurn && workOpen && work?.kind === 'artifact'
          ? (await artifactsInHand({ ...ctx(), conversationId: cid }, folderId))
            .find(a => a.id === work.id && a.conversationId === cid) : undefined;
        const selected = sourceTurn
          ? turns.find(t => !t.struck && t.id === sourceTurn)?.used?.filter(u => u.status === 'done')
            .flatMap(u => u.refs.filter(ref => ref.kind === 'convreport').map(ref => ref.id)) ?? []
          : workOpen && work?.kind === 'convreport' ? [work.id]
          : workOpen && work?.kind === 'artifact' ? (activeHtml ? [activeHtml.reportId + '@' + activeHtml.reportVersion] : [])
          : undefined;
        const target = selectEdition(reports, edition ?? { kind: 'presentation' }, selected);
        if (target && 'why' in target) { await replyDoc(target.why); return true; }
        if (target && replaceFormat) selectedReport = target.id;
        else if (target) {
          const call = { id: uid(), name: 'build_report', input: { reportId: target.id } } as CapCall;
          const r = await runCall({ ...ctx(), conversationId: cid, reportEdition: target }, call, { confirmed: false });
          if (!r.ok) { await replyDoc(r.why); return true; }
          await replyDoc(r.says, {
            used: [usedOf({ call, title: 'Prepare the document', kind: 'local', status: 'done', says: r.says, refs: r.refs, input: call.input as Record<string, unknown> })],
          });
          if (r.show && shownNow.current && deskWide()) showWork(r.show, { made: true });
          return true;
        }
      }
      if (!docIntent) return false;
      if (docIntent.kind === 'follow-up' && docIntent.export === 'html') {
        speakDoc(await exportDocument(cid, { turnId: sourceTurn }));
        return true;
      }
      if (docIntent.kind === 'offer') {
        await replyDoc(FORMAT_ASK, { suggestions: [...FORMAT_CHIPS_UPLOAD] });
        return true;
      }
      const as = creation.convertedFormat;
      if (docIntent.kind === 'follow-up' && docIntent.export === 'pdf' && !as) {
        await replyDoc('The PDF is on the document card — Download PDF.');
        return true;
      }
      if (as) {
        const latest = (await getStudy(cid)) as ToolStudy | undefined;
        const src = await conversionSource(text,factsOfConversation(latest ?? { facts: {} } as ToolStudy).actions ?? []);
        const cap = capabilityByName('make_procedure_from_source');
        const reports = latest ? outputsOfConversation(latest).reports.filter(r => r.sections.length) : [];
        const last = selectedReport ? reports.find(r => r.id === selectedReport) : reports[reports.length - 1];
        if (selectedReport && !last) { await replyDoc('I can’t find the selected report.'); return true; }
        if (src && cap?.kind === 'local' && (docIntent.kind === 'from-upload' || !last)) {
          const call = { id: uid(), name: 'make_procedure_from_source', input: { sourceId: src.id, as, name: formatTitle(as, src.name) } } as CapCall;
          const r = await runCall({ ...ctx(), conversationId: cid }, call, { confirmed: false });
          if (!r.ok) { await replyDoc(r.why); return true; }
          await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: r.says, byCode: true, suggestions: [...FORMAT_CHIPS_DRAFT],
            used: [usedOf({ call, title: cap.title, kind: 'local', status: 'done', says: r.says, refs: r.refs ?? [], input: call.input as Record<string, unknown> })] } as ColleagueTurn);
          if (r.show && shownNow.current && deskWide()) showWork(r.show, { made: true });
          speakDoc(r.says);
          if (docIntent.kind === 'from-upload' && docIntent.export === 'html') {
            const reportId = r.refs.find(ref=>ref.kind==='convreport')?.id;
            if(reportId) speakDoc(await exportDocument(cid, { reportId }));
            else await replyDoc('I could not verify the new document, so I left the HTML unchanged.');
          }
          return true;
        }
        if (last && docIntent.kind !== 'from-upload') {
          const title = as === 'presentation' ? last.title : formatTitle(as, last.title.replace(/\s+—\s+(SOP|work instruction|training|slides)$/i, ''));
          const call = { id: uid(), name: 'build_report', input: { reportId: last.id, title, form: as === 'presentation' ? 'presentation' : 'report' } } as CapCall;
          const reportCap = capabilityByName('build_report');
          const r = await runCall({ ...ctx(), conversationId: cid }, call, { confirmed: false });
          if (!r.ok) { await replyDoc(r.why); return true; }
          await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: r.says, byCode: true, suggestions: [...FORMAT_CHIPS_DRAFT],
            used: [usedOf({ call, title: reportCap?.title ?? 'Build the report', kind: 'local', status: 'done', says: r.says, refs: r.refs ?? [], input: call.input as Record<string, unknown> })] } as ColleagueTurn);
          if (r.show && shownNow.current && deskWide()) showWork(r.show, { made: true });
          speakDoc(r.says);
          return true;
        }
        await replyDoc(ASK_SOURCE_ONCE);
        return true;
      }
    }
    let file: Parameters<typeof exportWrittenDocument>[1] = creation.exportHtml;
    if (!file && visualRevision(text)) {
      const last = [...turns].reverse().find(t => !t.struck && t.kind === 'reply');
      const saved = last?.artifactId && outs.artifacts.find(a => a.id === last.artifactId);
      const refs = last?.used?.filter(u => u.status === 'done').flatMap(u => u.refs) ?? [];
      const id = saved ? saved.reportId : refs.find(r => r.kind === 'convreport')?.id.split('@')[0];
      if (id && outs.reports.some(r => r.id === id && textDocument(r))) file = { reportId:id };
    }
    const brief = creation;
    if (!file && brief.site) return false;
    const writing = !file && brief.writing;
    const draft = writing ? libraryDocument(writing) : undefined;
    if (file || draft) {
      let words: string;
      if (file) words = await exportDocument(cid, { ...file, turnId: sourceTurn });
      else if (draft) {
        try {
          const written = await writeDocumentDraft({ ...ctx(), conversationId: cid, documentPurpose:writing ? documentPurpose(writing.kind) : undefined, documentBasis:writing && writing.kind.toLowerCase() === 'worksheet' ? 'Blank worksheet from Luna’s operations library.' : 'General guidance from Luna’s manufacturing method library.' }, draft);
          words = `I’ve written “${written.ref.label}”.`;
          await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true, used: [usedOf(written.step)], suggestions: [...FORMAT_CHIPS_DRAFT] });
          if (writing && writing.html) words = await exportDocument(cid, { reportId: written.ref.id });
          else if (shownNow.current && deskWide()) showWork(written.ref, { made: true });
        } catch (e) {
          words = 'I couldn’t create the document. ' + (e instanceof Error ? e.message : '');
          await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true });
        }
      } else return false;
      if (hall) setHallGlass(words);
      if (spokenNow && voiceOn.current) {
        vMove({ type: 'reply-words' }); setSaying(words);
        speak(words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
      }
      return true;
    }
    if ((workOpen || fromDashboardShelf) && work?.kind==='artifact' && asksForDisplayedPlan(text)) {
      const allowed = await artifactsInHand({...ctx(),conversationId:cid},folderId);
      const dashboard = allowed.find(a=>a.id===work.id);
      const answer = dashboard && displayedPlanAnswer(dashboard);
      if (answer) {
        await appendTurn(patchStudy,cid,{id:uid(),at:Date.now(),who:WHO,kind:'reply',text:answer,byCode:true});
        if (hall) setHallGlass(answer);
        if (spokenNow && voiceOn.current) {vMove({type:'reply-words'}); setSaying(answer); speak(answer,finished=>{if (finished) reopen(true,()=>vMove({type:'speak-end'})); else vMove({type:'speak-end'});});}
        return true;
      }
    }
    const preceding = sourceTurn ? turns.find(t => t.id === sourceTurn) : turns.filter(t => !t.struck).slice(-1)[0];
    const pending = preceding?.kind === 'reply' && preceding.trackingOffer && preceding.artifactId
      ? outs.artifacts.find(a => a.id === preceding.artifactId && a.recipe && !a.tracking) : undefined;
    const track = trackingAnswer(text, !!pending);
    const trackingUrl = preceding?.trackLink && fileLinkIn(text);
    if (track !== undefined || trackingUrl) {
      const aid = pending?.id ?? preceding?.artifactId ?? (work?.kind === 'artifact' && workOpen ? work.id : undefined);
      if (aid) {
        let words: string;
        let trackLink: string | undefined;
        try {
          if (track || trackingUrl) {
            if (trackingUrl && preceding?.trackLink) await connectDashboardWorkbook(ctx(), cid, aid, preceding.trackLink, trackingUrl);
            else await refreshDashboard(ctx(), cid, aid, true);
            words = 'Tracking is on. I’ll check the source when you open this dashboard and update the figures while you’re viewing it.';
          } else {
            await freezeDashboard(cid, aid);
            words = 'I’ll keep this version as a snapshot in Artifacts.';
          }
        } catch (e) {
          trackLink = e instanceof DashboardLinkNeeded ? e.binding : trackingUrl ? preceding?.trackLink : undefined;
          words = e instanceof DashboardLinkNeeded ? e.message : 'I couldn’t update tracking. ' + (e instanceof Error ? e.message : 'The data source is unavailable.');
        }
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, artifactId: aid, ...(trackLink ? { trackLink } : {}), byCode: true });
        if (hall) setHallGlass(words);
        if (spokenNow && voiceOn.current) { vMove({ type: 'reply-words' }); setSaying(words); speak(words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); }); }
        return true;
      }
    }
    const briefing = briefingRequest(text);
    if (briefing || dashboardRequest(text)) {
      let artifact: HtmlArtifact | undefined;
      let reply: string;
      try {
        const saved = await dashboardFromChat(cid, sourceTurn ?? (workOpen && work?.kind === 'visuals' ? work.id : undefined), briefing);
        if (saved) {
          artifact = saved.artifact;
          reply = briefing ? `I saved “${artifact.title}” in Artifacts. It opens as a presentation.` : savedDashboardWords(saved);
        } else if (!briefing && wbList.length && !sourceTurn) return false;
        else if (briefing) reply = 'Which results would you like to present?';
        else { setDashboardFlow('new'); reply = 'Which files would you like on the dashboard? You can upload workbooks or connect their originals.'; }
      } catch (error) { reply = error instanceof MissingVisualEvidence ? error.message : `I couldn’t save the ${briefing ? 'briefing' : 'dashboard'}. Your original visuals are still in this conversation.`; }
      await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: reply, byCode: true, ...(artifact ? { artifactId: artifact.id, trackingOffer: !!artifact.recipe && !artifact.tracking } : {}) });
      if (hall) setHallGlass(reply);
      if (artifact && shownNow.current) showWork(artifactRef(artifact.id, artifact.title), { made: true });
      if (spokenNow && voiceOn.current) {
        vMove({ type: 'reply-words' }); setSaying(reply);
        speak(reply, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
      }
      return true;
    }
    const route = writing ? null : navigationIntent(text, window.location.hash.startsWith('#/projects'), { lineId: pageLineId, projectId: pageProjectId });
    if (route) {
      let href: string | undefined;
      let search: { scope: 'lines' | 'site' | 'projects'; query: string } | undefined;
      let words: string;
      if (route.kind === 'show-current') {
        const scope = cur?.scope ?? start?.scope;
        const target = route.target;
        const recordId = target === 'line' ? pageLineId ?? scope?.lineId : pageProjectId ?? scope?.projectId;
        if (recordId) {
          const input = target === 'line' ? { lineId: recordId } : { projectId: recordId };
          const result = await runCall(ctx(), { id: uid(), name: 'show_work', input }, { confirmed: false });
          if (result.ok && result.show) {
            showWork(result.show);
            words = result.says;
          } else {
            words = result.ok ? 'I couldn’t open that ' + target + '.' : result.why;
          }
        } else {
          words = 'Which ' + target + ' would you like to see?';
          search = { scope: target === 'line' ? 'lines' : 'projects', query: '' };
        }
      } else if (route.kind === 'section') {
        href = route.href; words = `Opening ${route.label}.`;
      } else if ('query' in route) {
        search = { scope: route.kind, query: route.query };
        words = route.query ? `Choose a line at ${route.query}.` : 'Choose a line by name or site.';
      } else {
        const found = await runCall(ctx(), { id: uid(), name: 'find', input: { words: route.name } }, { confirmed: false });
        if (!found.ok) return false;
        const matches = recordMatches(route.kind, route.name, found.refs);
        if (matches.length === 1) { href = matches[0].href; words = `Opening ${matches[0].label}.`; }
        else {
          search = { scope: route.kind === 'line' ? 'lines' : 'projects', query: route.name };
          words = matches.length ? `Which ${route.kind} matching “${route.name}” did you mean?` : `I couldn’t find a ${route.kind} matching “${route.name}”. Try another name in search.`;
        }
      }
      await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true } as ColleagueTurn);
      if (spokenNow && voiceOn.current) {
        vMove({ type: 'reply-words' }); setSaying(words);
        speak(words, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
      }
      if (search) openSearch(search.scope, search.query);
      else if (href && spokenNow && voiceOn.current) { setLunaPanel('open'); nav(href); }
      else if (href) openAsWork(href);
      return true;
    }
    /* A LINK TO A FILE, PASTED AND SENT (21 November, docs/CONNECTED-LUNA.md X1b): the message is nothing but a share link — so it is
       fetched and read as the file it is, in code, no AI asked. One that cannot be fetched is answered by the app in the cloud's own
       words. Any other web address, and a link among other words, goes to Luna as words. */
    const link = fileLinkIn(text);
    if (link) {
      setImported(`Fetching the file from ${linkKind(link)?.host ?? 'that link'}…`);
      try { const { file, origin } = await fetchLink(link); setImported(null); pickDoc(file, origin); }
      catch (e) {
        setImported(null);
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: `I could not read a file from that link. ${e instanceof Error ? e.message : String(e)}`, byCode: true } as ColleagueTurn);
      }
      return true;
    }
    /* CONVERSATION ACTS (24 November): "remind me tomorrow", "make a report", "send this to jane@…" — done in code, no AI asked. */
    if (resultIds) {
      const chat = await getStudy(cid);
      const available = new Set(chat ? outputsOfConversation(chat).results.map(r => r.id) : []);
      if (!resultIds.length || resultIds.some(id => !available.has(id))) {
        const words = 'I can no longer find all the figures behind that answer. Run the analysis again to recreate them.';
        await appendTurn(patchStudy, cid, {id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true});
        speakReply(words);
        return true;
      }
    }
    const act = resultIds && formatSelection(text) === 'A report' ? {kind: 'report' as const} : actFirst;
    if (act) {
      const asLocal = async (name: string, input: Record<string, unknown>): Promise<boolean> => {
        const cap = capabilityByName(name);
        if (!cap || cap.kind !== 'local') return false;
        const call = { id: uid(), name, input } as CapCall;
        const r = await runCall(ctx(), call, { confirmed: false });
        if (!r.ok) return false;
        if (r.show) showWork(r.show);
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: r.says, byCode: true,
          used: [usedOf({ call, title: cap.title, kind: 'local', status: 'done', says: r.says, refs: r.refs ?? [], input })] } as ColleagueTurn);
        speakReply(r.says);
        return true;
      };
      if (act.kind === 'remind') {
        if (await asLocal('remind_me', { when: act.when, what: act.what })) return true;
        return false;
      }
      const convNow = (await getStudy(cid)) as ToolStudy | undefined;
      if (act.kind === 'report') {
        const want = convNow ? reportInputOf(outputsOfConversation(convNow), resultIds) : null;
        if (!want) {
          const words = reportTopicQuestion;
          await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true } as ColleagueTurn);
          speakReply(words);
          return true;
        }
        if (await asLocal('build_report', want)) return true;
        return false;
      }
      const call = { id: uid(), name: 'send_email', input: { to: act.to } } as CapCall;
      const prepared = await prepareCall(ctx(), cid, call);
      if (!prepared.ok) {
        const words = prepared.why;
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true } as ColleagueTurn);
        speakReply(words);
        return true;
      }
      const rid = uid();
      const step: Step = { call: { ...call, input: prepared.input }, title: prepared.title, kind: 'write', status: 'waiting', says: '', refs: [], preview: prepared.preview, input: prepared.input };
      const waiting = "I'll send it — have a look at the card.";
      await appendTurn(patchStudy, cid, { id: rid, at: Date.now(), who: WHO, kind: 'reply', text: waiting, answering: 'waiting', byCode: true, used: [usedOf(step)] } as ColleagueTurn);
      setAsking(rid);
      const yes = await new Promise<boolean>(res => {
        waits.current.set(call.id, res);
        setWaitTick(n => n + 1);
        if (!voiceRef.current.talkOn) return;
        hearFor.current = call.id;
        const prompt = cardPrompt(waiting, { title: prepared.title, name: 'send_email', ...(prepared.preview ? { preview: prepared.preview } : {}) });
        if (voiceRef.current.speakOn && canSpeak()) speak(prompt, reopen);
        else reopen(true);
      });
      const r = yes ? await runCall(ctx(), { ...call, input: prepared.input }, { confirmed: true }) : undefined;
      if (r?.ok) await noteConfirmed(cid, call, r);
      const words = yes ? (r?.ok ? r.says : r?.why ?? 'I could not send it.') : 'You said not now — nothing was sent.';
      const status = yes ? (r?.ok ? 'done' as const : 'failed' as const) : 'declined' as const;
      await changeTurn(patchStudy, cid, rid, t => {
        const { answering: _a, ...rest } = t; void _a;
        return { ...rest, text: words, used: [usedOf({ ...step, status, says: words, refs: r && r.ok ? (r.refs ?? []) : [] })] };
      });
      setAsking(null);
      speakReply(words);
      return true;
    }
    // Nothing to act on locally unless this could be a presentation choice or a running measurement.
    if (!graphAsked(text, true) && !acceptsOffer(text) && !formatSelection(text)) {
      const candidate = await readStudy();
      if (!candidate || !runningMeasure(candidate)?.lineId) return false;
    }
    const conv = await getStudy(cid);
    /* "SHOW THAT AS A GRAPH" (colleague/autoChart): a graph of what was just worked out, and nothing else said — drawn by the app
       from that result through make_chart; "yes please" counts when the graph was what the last answer offered */
    if (conv) {
      const turns = turnsOfConversation(factsOfConversation(conv));
      const open = unansweredTurns(turns);
      const lastReply = sourceTurn ? turns.find(t => t.id === sourceTurn) : [...turns].reverse().find(t => t.kind === 'reply' && !t.answering);
      const canChoose = open.length === 1 && !turns.some(t => t.kind === 'reply' && t.answering);
      if (canChoose && lastReply?.suggestions?.includes('All formats') && acceptsOffer(text)) {
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: PRESENT_ASK, presentationResultIds: offeredResults(lastReply, turns), suggestions: [...PRESENT_CHIPS], byCode: true });
        speakReply(PRESENT_ASK);
        return true;
      }
      if (canChoose && lastReply?.suggestions?.includes('A table') && formatSelection(text) === 'A table') {
        const o = presentationOutputs(outputsOfConversation(conv), resultIds);
        const r = latestSaved(o.results);
        if (r) {
          const words = `Here it is as a table — ${r.title}.`;
          showWork({ kind: 'result', id: r.id, label: r.title, href: '' });
          await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true } as ColleagueTurn);
          speakReply(words);
          return true;
        }
      }
      if (canChoose && (graphAsked(text, presentOffered(lastReply?.suggestions)) || (resultIds && formatSelection(text) === 'Graphs'))) {
        const o = presentationOutputs(outputsOfConversation(conv), resultIds);
        const recent = latestSaved(o.results);
        const drawn = resultIds && recent && o.charts.find(c => chartNow(c).resultId === recent.id);
        if (drawn) {
          const words = 'Here is the graph of ' + recent.title + '.';
          showWork({kind: 'chart', id: drawn.id, label: recent.title, href: ''});
          await appendTurn(patchStudy, cid, {id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true});
          speakReply(words);
          return true;
        }
        const want = resultToDraw(o.results, new Set(o.charts.flatMap(c => c.versions.map(v => v.resultId))));
        if (want) {
          const call = { id: uid(), name: 'make_chart', input: want } as CapCall;
          const r = await runCall(ctx(), call, { confirmed: false });
          if (r.ok) {
            const title = o.results.find(x => x.id === want.resultId)?.title ?? 'that';
            const words = `Here it is as a graph — ${title}.`;
            if (r.show) showWork(r.show);
            await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true,
              used: [usedOf({ call, title: 'Make a chart', kind: 'local', status: 'done', says: r.says, refs: r.refs ?? [], input: want as unknown as Record<string, unknown> })] } as ColleagueTurn);
            speakReply(words);
            return true;
          }
        }
      }
    }
    const m = conv ? runningMeasure(conv) : undefined;
    if (!conv || !m?.lineId) return false;
    const before = turnsOfConversation(factsOfConversation(conv));
    const open = unansweredTurns(before);
    if (open.length !== 1 || before.some(t => t.kind === 'reply' && t.answering)) return false;
    const ws = await getWorkspace(m.lineId);
    if (!ws) return false;
    const earlier = m.events.map(e => (e.input as { reason?: unknown } | undefined)?.reason).filter((x): x is string => typeof x === 'string' && !!x.trim());
    const fast = fastCall(text, { tool: m.tool, machines: ws.assets ?? [], reasons: [...(ws.categories ?? []), ...earlier], ...(m.machine ? { machine: m.machine } : {}) });
    const cap = fast ? capabilityByName(fast.name) : undefined;
    if (!fast || !cap || cap.kind !== 'local') return false;
    saidAt.current = open[0].at;
    const call = { id: uid(), name: fast.name, input: fast.input } as CapCall;
    const r = await runCall(ctx(), call, { confirmed: false });
    if (!r.ok) return false;
    const refs = r.refs ?? [];
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: r.says, byCode: true,
      used: [usedOf({ call, title: cap.title, kind: 'local', status: 'done', says: r.says, refs, input: fast.input })] } as ColleagueTurn);
    if (fast.name === 'end_measurement') showWork(r.show);
    if (spokenNow && voiceOn.current) {
      vMove({ type: 'reply-words' }); setSaying(r.says);
      speak(r.says, finished => { if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
    } else if (voiceRef.current.speakOn) speak(r.says, reopen);
    return true;
  };

  const [boardChat,setBoardChat]=useState<{cid:string;owner:string;client:string;request:DesignRequest}>();
  const boardSource=useRef(study);
  useLayoutEffect(()=>{boardSource.current=study;},[study]);
  const designDoor=useRef<DesignDoor>(null);
  const sending = useRef(false);
  useLayoutEffect(() => {
    canLeave.current = () => !takingDownRef.current && !typingRef.current.trim() &&
      !sending.current && !asking && !voiceOn.current && !wbRunning.current.size && !(making.current && !sid.current) && !waits.current.size;
    return () => { canLeave.current = () => true; };
  }, [canLeave, asking]);
  const send = (words?: string, sourceTurn?: string, heard = false): Promise<void> => {
    if (sending.current || asking) return Promise.resolve();
    sending.current = true;
    /* one Send at a time; the flag let go however it ends */
    return (async () => {
      stopSpeaking();
      /* A room phrase is passed in. A typed line during the room keeps the microphone open. */
      const startedIn = sid.current;
      const submittedRevision = draftRevision.current;
      const keepEar = heard || (roomDown.current && words === undefined && !!ear.current);
      const text = (words ?? (ear.current && !keepEar ? await stopListening() : typingRef.current)).trim();
      const wasSpoken = heard || (spoken.current && !words && !keepEar);
      // Saving can finish after the next edit, even an edit back to the same words.
      // Suggestions and room speech never submit the contents of the editor.
      const clearSubmittedDraft = (cid = startedIn) => {
        if (words === undefined && !heard && editorMounted.current && sid.current === cid &&
            draftRevision.current === submittedRevision && typingRef.current.trim() === text) setBox('');
      };
      // A follow-up can cross into the private editor only from this
      // customer's ordinary chat. Recheck the exact turn after each read.
      if(startedIn&&study&&viewer&&shown&&!dock&&onEnvPage&&!start&&!folderId&&!folder&&!hall&&!roomDemo&&
        !takingDown&&!threads.length&&!workOpen&&!wbList.length&&!sourceTurn&&words===undefined&&
        !waits.current.size&&!wbRunning.current.size&&!photoQuestion.current&&(continuedBoardRequest(text)||savedBoardRequest(text)||boardReviewRequest(text)||boardFollowUp(text))){
        const source=chatBoardBrief(study,viewer,customer,text);
        const read=voiceOn.current;
        if(read)await closeVoice();
        if(!source){
          setSaid({text:'Please give me the lines and measures in a separate message for this customer. I’ve kept your request here.'});
          return;
        }
        const valid=()=>{
          const current=boardSource.current;
          return current?.id===startedIn&&sameBrief(source,chatBoardBrief(current,viewer,customer,text))&&
            editorMounted.current&&shownNow.current&&sid.current===startedIn&&
            submittedRevision===draftRevision.current&&typingRef.current.trim()===text;
        };
        const client=await boardClient(startedIn,viewer,customer,text,source).catch(()=>undefined);
        if(!valid())return;
        if(!client){
          setSaid({text:'Check the selected customer and the latest message. Your request is still here.'});
          return;
        }
        let accepted=false;
        setSaid(null);
        setBoardChat({cid:startedIn,owner:viewer,client,request:{text,spoken:read,brief:source.brief,boardChat:boardChatIdentity(study),valid,
          verify:async()=>await boardClient(startedIn,viewer,customer,text,source)===client,accept:()=>{
          if(accepted||!valid())return false;
          accepted=true;
          clearSubmittedDraft();
          return true;
        }}});
        return;
      }
      // Let the existing private editor handle this first turn, including its
      // own Stop, clarification, return point and approval. Never also send
      // it to general chat, or transport a file, project or previous chat.
      if(lunaProductEmpty&&!startedIn&&!study&&!start&&!folderId&&!hall&&!roomDemo&&
        !sourceTurn&&words===undefined&&!waits.current.size&&!wbRunning.current.size&&
        !photoQuestion.current&&!demoStart(text)&&homeDesignRequest(text)){
        const door=designDoor.current;
        const read=voiceOn.current;
        if(read)await closeVoice();
        if(!door?.client||!viewer){
          setSaid({text:door?'Choose a customer in Workspace, then send this again.':'Wait for your customer to appear, then send this again.'});
          return;
        }
        const valid=()=>editorMounted.current&&shownNow.current&&designDoor.current===door&&
          !sid.current&&submittedRevision===draftRevision.current&&typingRef.current.trim()===text;
        if(!valid())return;
        setSaid(null);
        let consumed=false;
        door.start({text,spoken:read,accept:()=>{
          if(consumed||!valid())return false;
          consumed=true;
          clearSubmittedDraft();
          return true;
        }});
        return;
      }
      const quietOpening=readWalkCue(text).kind==='listen'&&/\bjust listen\b/i.test(text);
      if(onPartner&&!takingDownRef.current&&!folderId&&!roomDemo&&!sourceTurn&&!waits.current.size&&(opensPartnerWalk(text)||quietOpening)){
        // A camera-first conversation already holds the evidence. Keep its identity.
        // Never pull an earlier discussion into a new walk report.
        const existing=sid.current;
        if(existing&&turns.length&&turns.every(t=>t.kind==='photo')&&!threads.length){
          const at=Date.now();
          const opening:ColleagueTurn=wasSpoken?{kind:'said',heard:text,id:uid(),at}:{kind:'typed',text,id:uid(),at};
          await patchStudy(existing,cur=>({facts:{...cur.facts,note:true,noteOrigin:'walk',liveWalk:quietOpening?'listening':'replying',
            turns:[...turnsOfConversation(factsOfConversation(cur)),opening]} as ToolStudy['facts']}));
          clearSubmittedDraft(existing);
          if(sid.current===existing)await saidByCode(existing,{words:quietOpening?'Listening.':walkIntro},wasSpoken);
          return;
        }
        clearSubmittedDraft();
        onPartner({words:text,voice:voiceOn.current||wasSpoken});
        return;
      }
      /* A WALK COMMAND (10 December): "continue our walk in U3 divider", "start a walk on the filler", or the place after Start walk —
         read in code, no AI asked, nothing kept in this chat. */
      if (text) {
        const place = askPlace.current && takingDownRef.current && !startPartner(text) && readWalkCue(text).kind === 'none' ? placeAnswer(text) : undefined;
        if (askPlace.current && takingDownRef.current) askPlace.current = false;
        const workReply = !place && !takingDownRef.current && !sourceTurn && !folderId && !roomDemo
          ? await runWork(text,session?.user.id||'') : undefined;
        const said = workReply ? {says:workReply,leaves:false} : place ? undefined : onWalkWords?.(text);
        if (place || said) {
          clearSubmittedDraft(); setSaid(null);
          if (place) keepPlace(place, false);
          if (!said?.leaves) {
            const words = place ? `At ${place}. Go ahead.` : (said?.says ?? '');
            if (!place) setSaid({ text: words });
            if (canSpeak() && (voiceOn.current || voiceRef.current.speakOn)) {
              if (voiceOn.current) { vMove({ type: 'reply-words' }); setSaying(words); }
              speak(words, finished => { if (!voiceOn.current) return; if (finished) reopen(true, () => vMove({ type: 'speak-end' })); else vMove({ type: 'speak-end' }); });
            } else if (voiceOn.current) { vMove({ type: 'answered-silently' }); reopen(true); }
          }
          return;
        }
      }
      if (roomDemo || demoStart(text)) {
        if (!text) return;
        clearDemoAdvance();
        clearSubmittedDraft(); setSaid(null);
        const controller = new AbortController();
        activeDemoRequest.current = controller;
        setDemoBusy(true);
        let next: RoomDemo | null;
        try {
          next = roomDemo ? await demoAnswer(roomDemo, text, controller.signal) : startDemo();
        } catch {
          next = roomDemo && { ...roomDemo, words: 'The handover could not be saved. You can ask me to try again.' };
        }
        setDemoBusy(false);
        if (controller.signal.aborted) return;
        setRoomDemo(next);
        if (next) {
          if (canSpeak()) {
            if (voiceOn.current) vMove({ type: 'reply-words' });
            speak(next.words, finished => {
              if (!finished || controller.signal.aborted) return;
              if (voiceOn.current) reopen(true, () => vMove({ type: 'speak-end' }));
              if (next.playing && demoPlaying.current) demoAdvance.current=window.setTimeout(()=>{ if (demoPlaying.current) void sendRef.current('Next'); },5500);
            });
          } else if (voiceOn.current) reopen(true);
        } else if (voiceOn.current) {
          await closeVoice();
        }
        return;
      }
      /* CARRY ON (10 December, colleague/resume): "continue", "where were we" said into a NEW conversation opens the last one about the
         line or project on the screen (else the last one), and her voice goes on in it — never inside a conversation, never a walk */
      if (text && !study && !takingDown && resumeIntent(text)) {
        const target = lastChat;
        if (target) {
          clearSubmittedDraft();
          setSaid(null);
          /* the voice lens carried on (10 December): she was heard, so the microphone is open again in the conversation opened */
          const inVoice = voiceOn.current;
          const listening = inVoice || wasSpoken;
          const go = () => resumeConversation(target.id, listening);
          const words = target.onScreen ? 'Carrying on where we left off here.' : 'Carrying on from our last conversation.';
          if (inVoice && wasSpoken && canSpeak()) { vMove({ type: 'reply-words' }); setSaying(words); speak(words, () => go()); }
          else go();
          return;
        }
      }
      // A brand new greeting has no existing work to resolve. Persist both turns
      // with the conversation so sync and every open view see one complete exchange.
      if (!sid.current && !making.current && !study && !asNote && !takingDown && !walk &&
          !sourceTurn && !checkIn && !waits.current.size && !workOpen && !fromDashboardShelf &&
          fastChatKind(text) === 'hello' && !meetingOpener(text)) {
        const greeting = helloSaid(text, { spoken: wasSpoken, name: greetName(email, chosenName), hour: new Date().getHours() });
        if (greeting) {
          const started = performance.now();
          making.current = make(s => {
            const context = factsOfConversation(s);
            const scope = currentThread(context.threads ?? [])?.scope;
            const operation = uid(), at = Date.now();
            const prepared = prepareWork(text, [], scope?.lineId ?? manualLineId);
            const workBrief = captureWork({conversation:s.id, operation, prepared, facts:context, history:[], open:null, outputs:outs});
            const ms = Math.round(performance.now() - started);
            return [
              {id:operation, at, workBrief, ...(me ? {who:me} : {}), ...(wasSpoken ? {kind:'said' as const, heard:text} : {kind:'typed' as const, text})},
              {id:uid(), at:at+1, kind:'reply', who:WHO, text:greeting, byCode:true, inReplyTo:operation,
                actionScope:{...scope}, timing:{firstTextMs:ms,completeMs:ms,rounds:0}},
            ];
          });
          const created = await making.current;
          if (sid.current !== created || !editorMounted.current) return;
          clearSubmittedDraft(created);
          setSaid(null);
          playImmediate(greeting, wasSpoken, speakGreeting);
          return;
        }
      }
      const cid = await ensure();
      /* An empty send on a note must not ask her. The lines stay until a line addresses her. */
      if (!text && takingDown) return;
      if (text && checkIn) {
        await patchStudy(cid, cur => ({ facts: { ...cur.facts, room: [], previousMeetingRoom: returningRoom } }));
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), kind: 'reply', text: checkIn, byCode: true });
        setReturningRoom([]);
      }
      let prepared: PreparedWork | undefined;
      if (text) {
        if (hall) setHallGlass('');
        const selectedReply = sourceTurn ? turns.find(t => t.id === sourceTurn) : [...turns].reverse().find(t => !t.struck && t.kind === 'reply');
        const reportRequested = conversationAct(text, todayISO())?.kind === 'report' || formatSelection(text) === 'A report';
        const resultIds = reportRequested || formatSelection(text) || graphAsked(text, true)
          ? offeredResults(selectedReply, turns, reportRequested) : undefined;
        const operation = uid();
        // A different instruction ends a failed exchange. Otherwise the next
        // prompt would concatenate it with the failed work and replay both.
        const previous = turns[turns.length - 1];
        if (previous?.kind === 'reply' && previous.answering && !previous.struck && !askingRef.current && !retryWords(text)) {
          await changeTurn(patchStudy,cid,previous.id,t => t.answering
            ? {...t,answering:undefined,byCode:true,text:t.text || 'I couldn’t finish that request.'} : t);
        }
        const active = study?.id === cid ? study : await getStudy(cid);
        if (!active || sid.current !== cid) return;
        const context = factsOfConversation(active);
        prepared = prepareWork(text, turns, currentThread(context.threads ?? [])?.scope.lineId ?? manualLineId,
          !waits.current.size && (!takingDownRef.current || /^luna\b/i.test(text)));
        const workBrief = captureWork({conversation:cid,operation,prepared,facts:context,history:turns,sourceTurn,
          open:workOpen || fromDashboardShelf ? work : null,outputs:outs,selection:drilled.current});
        await appendTurn(patchStudy, cid, { id: operation, workBrief, at: Date.now(), ...(me ? { who: me } : {}), ...(resultIds?.length ? {presentationResultIds: resultIds} : {}), meetingSpeaker: chatSpeaker(text, checkIn ? [] : facts?.room ?? []), ...(wasSpoken ? { kind: 'said' as const, heard: text } : { kind: 'typed' as const, text }) });
        clearSubmittedDraft(cid);
        setSaid(null);
        /* a tap said out loud while a measurement runs is answered in code — no AI asked (colleague/fastPath) */
        const resuming = previous?.kind === 'reply' && previous.answering && retryWords(text);
        if (!resuming && await answeredInCode(cid, text, prepared, wasSpoken, workBrief.sourceTurn, resultIds)) return;
      }
      await ask(cid, prepared);
    })().finally(() => {
      sending.current = false;
      /* words said from another page while this was being answered are waiting — offered again now it is done */
      if (peekPendingSay()) window.setTimeout(() => window.dispatchEvent(new Event(SAY_EVENT)), 0);
    });
  };

  const chooseSuggestion = (turn: ColleagueTurn, label: string) => {
    const loss = turn.lossChoices?.find(choice => choice.label === label);
    const savedDocument = (label === 'Slides' || label === 'HTML') &&
      turn.used?.some(step => step.status === 'done' && step.refs.some(ref => ref.kind === 'convreport'));
    if (savedDocument || loss || (presentOffered(turn.suggestions) && (formatSelection(label) || label === GRAPH_OFFER))) {
      void send(loss?.prompt ?? label, turn.id);
      return;
    }
    setBox(label);
    box.current?.focus();
  };

  /* WORDS FROM ANOTHER PAGE (Today's box, W7): sent through this same Send once the conversation is here — never twice, and NEVER
     DROPPED. Send refuses while she is working, and these words had already been taken when it did: a question asked from Today as
     her last answer was landing was lost without a word (22 November — the gate's own Today story, under load). Now they are taken
     only when Send can take them; said while she is still answering they WAIT, and go the moment she has finished. */
  const sendRef = useRef(send); sendRef.current = send;
  /** Stop the room. The last phrase is kept. The sound is not. */
  const stopRoom = async () => {
    roomDown.current = false;
    setRoomOn(false);
    setHearing('');
    clearTurn();
    const live = ear.current;
    if (!live) return;
    ear.current = null;
    setListening(false);
    stopQuiet();
    if (voiceRef.current.soundOn) earcon('stop');
    const cut = await live.stop();
    const said = cut.words.trim();
    if (said) await sendRef.current(said, undefined, true);
  };
  const beginRoom = () => {
    if (roomDown.current && ear.current) return;
    roomDown.current = true;
    setRoomOn(true);
    setHearing('');
    if (!ear.current) startListening({ room: true });
  };
  const startRoom = () => {
    if (roomDown.current) { void stopRoom(); return; }
    beginRoom();
  };
  beginRoomRef.current = beginRoom;
  stopRoomRef.current = stopRoom;
  finishWalkRef.current = async (cid, text) => {
    const decision = decideWalk(walkModeRef.current, text);
    if (decision.mode !== walkModeRef.current) {
      walkModeRef.current = decision.mode;
      setWalkMode(decision.mode);
      await patchStudy(cid, cur => ({ facts: { ...cur.facts, liveWalk: decision.mode } as ToolStudy['facts'] }));
    }
    if (decision.say) {
      cutSpeech();
      await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: decision.say, byCode: true });
      setSaying(decision.say);
      if (canSpeak()) {
        if (voiceOn.current) vMove({ type: 'reply-words' });
        speak(decision.say, finished => { if (finished && voiceOn.current) reopen(true, () => vMove({ type: 'speak-end' })); });
      }
    }
    if (decision.caption) {
      const fresh = await getStudy(cid);
      const turns = fresh ? turnsOfConversation(factsOfConversation(fresh)) : [];
      const attached = attachPhotoCaption(turns, decision.caption);
      if (attached.photoId) await changeTurn(patchStudy, cid, attached.photoId, t => ({ ...t, text: decision.caption }));
    }
    if (decision.recap) {
      const fresh = await getStudy(cid);
      const turns = fresh ? turnsOfConversation(factsOfConversation(fresh)) : [];
      const words = walkReceipt(turns);
      await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true });
      setSaying(words);
      if (canSpeak()) {
        if (voiceOn.current) vMove({ type: 'reply-words' });
        speak(words, finished => { if (finished && voiceOn.current) reopen(true, () => vMove({ type: 'speak-end' })); });
      }
      return true;
    }
    if (!decision.hold) return false;
    if (decision.cue === 'stop' || decision.cue === 'listen') {
      if (!roomDown.current) beginRoom();
    }
    const offered = placeOffer(text);
    const position = (await getStudy(cid))?.facts as { position?: WalkStop } | undefined;
    if (offered && !placeAlready(position?.position, offered)) setPlaceAsk(offered);
    if (voiceOn.current && !decision.say) { vMove({ type: 'answered-silently' }); reopen(true); }
    return true;
  };
  pressWalkRef.current = async (text, listenAfter) => {
    cutSpeech();
    if (readWalkCue(text).kind === 'stop') takeFloor.current();
    const cid = await ensure();
    await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), ...(me ? { who: me } : {}), kind: 'said', heard: text, text });
    await finishWalkRef.current(cid, text);
    if (listenAfter && !roomDown.current) beginRoom();
  };
  /* THE HAND OVER BUTTON (10 December): a walk with a report building, or finished — the PDF made now, with its photos, and handed over */
  const walkReportStatus = (facts as { walkReport?: { status?: string } } | undefined)?.walkReport?.status;
  const handable = takingDown && (walkReportStatus === 'building' || walkReportStatus === 'done');
  const [handing, setHanding] = useState(false);
  const handOverPress = () => {
    const cid = sid.current;
    if (!cid || handing) return;
    setHanding(true);
    void (async () => {
      try { const handed = await handOverTurn(cid, 'hand it over', Date.now()); if (handed) await saidByCode(cid, handed, false); } finally { setHanding(false); }
    })();
  };
  const leavingNote = useRef(false);
  const saveAndLeaveNote = async () => {
    try {
      cancelReopen();
      clearTurn();
      voiceOn.current = false;
      stopSpeaking();
      setVoice(false);
      vMove({ type: 'close' });
      if (roomDown.current) await stopRoom();
      else if (ear.current) await stopListening();
      const pending = typingRef.current.trim();
      if (pending) {
        const cid = await ensure();
        await appendTurn(patchStudy, cid, { id: uid(), at: Date.now(), kind: spoken.current ? 'said' : 'typed', text: pending, ...(spoken.current ? { heard: pending } : {}), ...(me ? { who: me } : {}) });
        setBox('');
      }
      if (sid.current) {
        const done = await finishWalkReport(sid.current, Date.now());
        if (done) await appendTurn(patchStudy, sid.current, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: done.words, byCode: true, ...(done.artifact ? { artifactId: done.artifact.id } : {}) } as ColleagueTurn);
      }
      if (editorMounted.current && shownNow.current) (onEndNote ?? onNew)();
    } catch {
      setSaid({ text: 'Could not finish saving the note. Your note is still open. Try again.', bad: true });
    }
  };
  const endNote = () => {
    if (leavingNote.current) return;
    leavingNote.current = true;
    void saveAndLeaveNote().finally(() => { leavingNote.current = false; });
  };
  /** The person names the place. A sentence does not set it. Yes on the offer does, and so does the box. Later photos stamp it. */
  const keepPlace = (raw: string, alsoLine: boolean) => {
    const said = raw.trim().slice(0, 120);
    if (!said) return;
    setPlaceAsk(null);
    void (async () => {
      const cid = await ensure();
      const r = await runCall({ ...ctx(), conversationId: cid }, { id: uid(), name: 'set_position', input: { area: said, said } } as CapCall, { confirmed: false });
      if (!r.ok) { setSaid({ text: r.why, bad: true }); return; }
      if (alsoLine) {
        setWhere('');
        await sendRef.current(`At ${said}`, undefined, true);
      }
      setSaid({ text: `At ${said}. Photos taken after this keep that place.` });
    })();
  };
  const markPlace = () => keepPlace(where, true);
  const askingRef = useRef(asking); askingRef.current = asking;
  const takeSaid = useRef(() => {
    if (sending.current || askingRef.current) return;
    const w = takePendingSay();
    if (w) void sendRef.current(w);
  });
  useEffect(() => {
    const take = () => takeSaid.current();
    const t = window.setTimeout(take, 0);
    window.addEventListener(SAY_EVENT, take);
    return () => { window.clearTimeout(t); window.removeEventListener(SAY_EVENT, take); };
  }, []);
  /* (she has finished: what was said meanwhile is sent — words from another page, and, in the voice conversation, a turn whose pause
     ended while she was still working: looked at again now) */
  useEffect(() => {
    if (asking) return undefined;
    const t = window.setTimeout(() => {
      takeSaid.current();
      if (voiceOn.current && ear.current && typingRef.current.trim() && turnTimer.current === null) lookTurn.current();
    }, 0);
    return () => window.clearTimeout(t);
  }, [asking]);

  /* THE HEADSET'S BUTTON — one press: listen; stop and send; stop the reply and listen; or nothing while it works */
  pressRef.current = () => {
    const phase = phaseOf({ talkOn: voiceRef.current.talkOn, listening: !!ear.current, speaking: isSpeaking(), asking: !!asking });
    const card = [...waits.current.keys()].pop();
    switch (pressAction(phase, ear.current ? typingRef.current : '', !!asking, !!card)) {
      case 'listen': if (card) hearFor.current = card; startRef.current(); break;
      case 'interrupt': cutSpeech(); startRef.current(); break;
      case 'send': void send(); break;
      case 'stop': void stopListening(); break;
      case 'none': setSaid({ text: 'Luna is working on it — press again once she has answered.' }); break;
    }
  };

  /* ---- THE VOICE CONVERSATION'S PRESSES ---- */
  /** The end of what was said: sent into this conversation through the same Send — or a spoken command, or nothing yet. */
  endTurnRef.current = () => {
    clearTurn();
    if (roomDown.current) {
      if (asking || sending.current) {
        turnTimer.current = window.setTimeout(() => lookTurn.current(ear.current?.now() ?? { final: '', interim: '' }), 400);
        return;
      }
      const piece = ear.current?.cut();
      const said = (piece?.words ?? '').trim();
      setHearing('');
      if (!said) return;
      if (stopsRoom(said) || !noteKeeps(said, todayISO())) {
        roomDown.current = false;
        setRoomOn(false);
        const live = ear.current;
        ear.current = null;
        setListening(false);
        void live?.stop();
      }
      void send(said, undefined, true);
      return;
    }
    if (!voiceOn.current || asking || sending.current) return;
    const words = typingRef.current.trim();
    const cmd = voiceCommand(words);
    if (cmd === 'end') { void closeVoice(); return; }
    if (cmd === 'stop') { cutSpeech(); ear.current?.cut(); base.current = ''; setBox(''); takeFloor.current(); vMove({ type: 'stop-command' }); return; }
    if (!words || hearFor.current) return;   /* a card waits: only its phrases answer it */
    vMove({ type: 'turn-end' });
    void send();
  };
  const openVoice = () => {
    voiceOn.current = true;
    setVoice(true); setVNote(''); setSaying('');
    vMove({ type: 'open' });
    if (checkIn && canSpeak()) {
      setHallGlass(checkIn); setSaying(checkIn);
      speak(checkIn, finished => { if (finished && voiceOn.current) startRef.current(); });
    } else startListening();
  };
  /* VOICE FROM ANOTHER PAGE (Today's voice button, 11 November): the voice conversation started here, once */
  const openVoiceRef = useRef(openVoice); openVoiceRef.current = openVoice;
  useEffect(() => {
    const take = () => { if (takePendingVoice()) openVoiceRef.current(); };
    const t = window.setTimeout(take, 0);
    window.addEventListener(VOICE_EVENT, take);
    return () => { window.clearTimeout(t); window.removeEventListener(VOICE_EVENT, take); };
  }, []);
  /* THE WALK'S OWN OPENING (10 December): Start walk, Continue walk, or "continue our walk in U3 divider" — the note opens, Luna says
     where she is, and the microphone opens. A new walk with no place asks for it by voice, or the box takes it typed. */
  const walkIntro='Let’s work through it together. Tell me where you are and what you see. You can take photos as we go.';
  const beginWalkVoice = (welcome: string) => {
    voiceOn.current = true;
    setVoice(true); setVNote(''); setSaying(welcome);
    vMove({ type: 'open' });
    if (welcome && canSpeak()) speak(welcome, finished => { if (finished && voiceOn.current) startRef.current(); });
    else startListening();
  };
  useEffect(() => {
    if (!walk || walkStarted.current) return;
    if (id && study === undefined) return;
    walkStarted.current = true;
    if(walk.opening){
      void ensure().then(()=>{
        if(editorMounted.current && walk.opening?.voice)beginWalkVoice(readWalkCue(walk.opening.words).kind==='listen'?'':walkIntro);
      }).catch(()=>setSaid({text:'I couldn’t save this walk. Check your storage and try again.'}));
      return;
    }
    if (walk.resume) {
      if (sid.current && walkModeRef.current !== 'replying') {
        walkModeRef.current = 'replying'; setWalkMode('replying');
        void patchStudy(sid.current, cur => ({ facts: { ...cur.facts, liveWalk: 'replying' } as ToolStudy['facts'] }));
      }
    } else if (walk.place) keepPlace(walk.place, false);
    else askPlace.current = true;
    beginWalkVoice(walkWelcome(walk));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk, study]);
  const hallOpened = useRef(false);
  useEffect(() => {
    if (!hall || hallOpened.current) return;
    hallOpened.current = true;
    if (!talkOn) setTalkOn(true);
    if (!speakOn && canSpeak()) setSpeakOn(true);
    /* a walk opened full screen is already listening (beginWalkVoice) — never muted under it */
    if (walk) return;
    /* Conversation mode opens full screen without starting the microphone — the person taps Talk (TV-safe, no gesture race). */
    voiceOn.current = true;
    setVoice(true);
    setVNote('');
    setSaying('');
    vMove({ type: 'open' });
    vMove({ type: 'mute' });
  }, [hall, walk, talkOn, speakOn, setTalkOn, setSpeakOn]);
  const switchingToText = useRef(false);
  const resumeTyping = useRef(false);
  useEffect(() => {
    if (voice || !resumeTyping.current) return;
    resumeTyping.current = false;
    // Only the explicit Text control returns to the composer. Ending a walk
    // or dismissing a call should not summon a keyboard on the next screen.
    if (shownNow.current && !voiceOn.current && document.activeElement === document.body) {
      box.current?.focus({ preventScroll: true });
    }
  }, [voice]);
  const closeVoice = async (keepObservation = false) => {
    if (switchingToText.current) return;
    switchingToText.current = true;
    const finishSwitch = () => { switchingToText.current = false; };
    cancelReopen();
    clearTurn();
    stopSpeaking();
    voiceOn.current = false;
    const wasDictating=spoken.current;
    const capture = keepObservation && takingDownRef.current && !sending.current;
    const fromRoom = roomDown.current;
    try {
      if (fromRoom) await stopRoom();
      const pending = (ear.current ? await stopListening() : typingRef.current).trim();
      // A tap on Text can beat voice endpointing. Keep the last observation
      // in the original walk before making the composer available for typing.
      // A command, confirmation or mixed manual draft stays editable.
      if (capture && !fromRoom && pending && wasDictating && !base.current.trim()
        && noteKeeps(pending, todayISO()) && !walkControl(pending) && !voiceCommand(pending)) {
        const cid = await ensure();
        await appendTurn(patchStudy,cid,{id:uid(),at:Date.now(),kind:'said',heard:pending,...(me ? {who:me} : {})});
        if (typingRef.current.trim() === pending) setBox('');
      }
    } catch {
      setSaid({text:'I couldn’t finish saving the last phrase. Check the note before continuing.',bad:true});
    } finally {
      finishSwitch();
    }
    resumeTyping.current = keepObservation && !(hall && !takingDown);
    setVoice(false);
    vMove({ type: 'close' });
    if (hall && !takingDown) onHallExit?.();
  };
  const voiceTap = () => {
    if (vState === 'listening' || vState === 'transcribing') { if (typingRef.current.trim()) endTurnRef.current(); return; }
    if (vState === 'processing' || vState === 'preparing') return;
    setVNote('');
    if (vState === 'idle') vMove({ type: 'unmute' });
    startListening();
  };
  const voiceInterrupt = () => { clearTurn(); cutSpeech(); vMove({ type: 'interrupt' }); startListening(); };
  const voiceMute = () => {
    if (vState === 'idle') { setVNote(''); vMove({ type: 'unmute' }); startListening(); return; }
    cancelReopen();
    clearTurn();
    cutSpeech();
    if (ear.current) void stopListening();
    vMove({ type: 'mute' });
  };
  /* a headset paired or dropped while talking — said, as the phone moves the sound itself */
  const hadHeadset = useRef(route.headset);
  useEffect(() => {
    if (route.headset === hadHeadset.current) return;
    hadHeadset.current = route.headset;
    if (voiceOn.current) setVNote(route.headset ? `${route.name ?? 'A headset'} connected — the phone sends Luna’s voice to it.` : 'The headset went — Luna is on the phone’s speaker now.');
  }, [route.headset, route.name]);

  /* BACK TO THIS — a parked thread made current through the set_focus capability, as the colleague does it */
  const backTo = async (t: Thread) => {
    const cid = sid.current;
    if (!cid) return;
    const r = capabilityByName('set_focus') ? await runCall(ctx(), { id: uid(), name: 'set_focus', input: { title: t.title, ...(Object.keys(t.scope).length ? { scope: t.scope } : {}) } } as CapCall, { confirmed: false }) : { ok: false as const, why: 'no set_focus' };
    if (!r.ok) await changeThreads(patchStudy, cid, ts => setCurrent(ts, t.title, t.scope, Date.now(), uid()));
    setCtxSheet(false);
  };

  /* the newest turn in sight */
  const scroller = useRef<HTMLOListElement>(null);
  const newest = `${turns.length}:${turns[turns.length - 1]?.answering ?? ''}:${turns[turns.length - 1]?.used?.length ?? 0}:${words.length}`;
  // Follow a new question, but let someone read older evidence during a reply.
  // Streaming, tool updates and Stop all belong to the same question.
  let lastInput = '';
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i].kind !== 'reply') { lastInput = turns[i].id; break; }
  }
  const followReply = useRef(true);
  const lastPosition = useRef({top:0,end:0});
  // A token or a resize can arrive before the scroll event. Compare with the
  // previous bottom too, so a return to the end resumes following immediately.
  const trackPosition = useCallback((el:HTMLOListElement) => {
    const previous=lastPosition.current;
    const top=el.scrollTop;
    const end=Math.max(0,el.scrollHeight-el.clientHeight);
    if (end-top<=48 || (top>previous.top && top>=previous.end-1)) followReply.current=true;
    else if (top<previous.top) followReply.current=false;
    lastPosition.current={top,end};
  },[]);
  const followEnd = useCallback((el:HTMLOListElement) => {
    trackPosition(el);
    if (!followReply.current) return;
    // Repeated smooth scrolls compete with each other as tokens arrive.
    const {end,top}=lastPosition.current;
    if (Math.abs(end-top)>0.5) el.scrollTo({ top:end, behavior:'instant' });
    lastPosition.current={top:el.scrollTop,end};
  },[trackPosition]);
  useLayoutEffect(() => {
    followReply.current=true;
    lastPosition.current={top:0,end:0};
  },[study?.id,lastInput]);
  useLayoutEffect(() => {
    const el=scroller.current;
    if (!el) return;
    if (!turns.length) {
      el.scrollTo({top:0,behavior:'instant'});
      return;
    }
    followEnd(el);
    if (followReply.current && !isDesk() && el.scrollHeight<=el.clientHeight) el.lastElementChild?.scrollIntoView({block:'end'});
  },[newest,study?.id,lastInput,turns.length,followEnd]);
  useLayoutEffect(() => {
    const el=scroller.current;
    if (!el || !turns.length || typeof ResizeObserver==='undefined') return;
    const observer=new ResizeObserver(()=>{ if (el.isConnected && el.clientHeight) followEnd(el); });
    observer.observe(el);
    if (el.lastElementChild) observer.observe(el.lastElementChild);
    return ()=>observer.disconnect();
  },[study?.id,lastInput,turns.length,followEnd]);

  const [ctxSheet, setCtxSheet] = useState(false);
  const [prefsSheet, setPrefsSheet] = useState(false);
  const [settingsSheet, setSettingsSheet] = useState(false);
  /* THE BOX, as a chat's (9 November — Rowland: "a user interface much like I have with you … wide open text screen … add a picture,
     add a document at the bottom … much like WhatsApp"): the words over a row of presses — ＋ (a photo taken, photos, a factory
     document), the microphone and Send; the box grows with what is typed; at a desk the context can be put away for a wide page */
  const camIn = useRef<HTMLInputElement>(null);
  const [attach, setAttach] = useState(false);
  /* CONNECT TO MICROSOFT (20 November, docs/CONNECTED-LUNA.md X1): a file chosen from SharePoint or OneDrive, read as an upload */
  const [msPick, setMsPick] = useState(false);
  const dashboardCustomer=useStoredClient();
  const [dashboardFlow,setDashboardFlow] = useState<'new'|HtmlArtifact|null>(null);
  const dashboardReturn = useRef<{folder?:string}>();
  const fromDashboardShelf = liveRoute.name === 'ai' && liveRoute.query.get('from') === 'dashboards';
  const shelfFolder = liveRoute.query.get('shelfFolder') || undefined;
  const dashboardStartRequested = liveRoute.name === 'ai' && liveRoute.query.get('dashboard') === 'new';
  useEffect(()=>{
    if (!dashboardStartRequested || !shown) return;
    dashboardReturn.current = fromDashboardShelf ? {folder:shelfFolder} : undefined;
    setDashboardFlow('new');
    const q = new URLSearchParams(window.location.hash.split('?')[1]);
    q.delete('dashboard');
    navReplace('/ai' + (q.size ? '?' + q.toString() : ''));
  },[dashboardStartRequested,shown,fromDashboardShelf,shelfFolder]);
  /* CONNECT (21 November, X1b — "one click, one button. Connect. And then what am I connecting to?"): Luna’s ＋ sheet, a full-height
     column on Luna. A file by its link is the factory page (`#/factory/data?link=1`) — never this sheet. `?link=1` on `#/ai` still
     opens the sheet, for a leftover address. */
  const [connect, setConnect] = useState<ConnectStep | null>(null);
  const microsoftAsked = liveRoute.name === 'ai' && liveRoute.query.get('microsoft') === '1';
  useEffect(() => { if (microsoftAsked) setMsPick(true); }, [microsoftAsked]);
  const linkAsked = liveRoute.name === 'ai' && liveRoute.query.get('link') === '1';
  useEffect(() => { if (linkAsked) setConnect('link'); }, [linkAsked]);
  const attachRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!attach) return;
    const away = (e: PointerEvent) => { if (!attachRef.current?.contains(e.target as Node)) setAttach(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAttach(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [attach]);
  const pickFrom = (el: HTMLInputElement | null) => {
    setAttach(false);
    if (!el) return;
    // A native picker can return to the body when its menu item unmounts.
    // Resume an unfinished message only in this same, still visible chat.
    const chat = sid.current;
    const editor = box.current;
    const trigger = document.activeElement;
    const resumeEditor = () => {
      el.oncancel = null;
      el.onchange = null;
      if (!editor?.isConnected || editor !== box.current || chat !== sid.current ||
          !shownNow.current || voiceOn.current || !editor.value.trim()) return;
      const active = document.activeElement;
      if (active === document.body || active === trigger || active === el) {
        editor.focus({ preventScroll: true });
      }
    };
    el.oncancel = resumeEditor;
    if (el === photoIn.current || el === camIn.current) el.onchange = resumeEditor;
    el.click();
  };
  /* THE LIVE CAMERA ON A WALK (10 November, docs/FACTORY-WALK.md): the app's own camera full screen (tools/video/VideoRecorder, as the
     attach sheet's), each picture kept at once and stamped with where the person is; the camera stays open for the next. Where the
     browser has no live camera, the phone's own camera through the file box, as before. */
  const [camera, setCamera] = useState(false);
  const takePhoto = () => { setAttach(false); if (videoCaptureSupported()) setCamera(true); else pickFrom(camIn.current); };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [typing]);
  /* THE WORK BESIDE THE CONVERSATION, WHEN THERE IS WORK (Luna identity, 11 November — Rowland: "Luna needs an environment in which
     the conversation and the work being carried out can coexist … The interface should adapt to what the user is doing").
     An empty or chatting conversation stays wide and calm (F2); once it holds real work — an investigation agreed, a draft being
     filled, a line or project in hand, things noted — the work stands beside it. The person's own Show / Hide is kept per device
     and wins from then on. (`wide` is worked out below, once the work is known.) */
  const timers = useTimers();
  const reminders = useReminders(session?.user.id);
  const canSend = !loadingScope && !asking && (typing.trim().length > 0 || (!takingDown && !!study && unansweredTurns(turns).length > 0));
  const waitingCard = turns.some(t => (t.used ?? []).some(u => u.status === 'waiting' && waits.current.has(u.callId)));
  /* Luna product env, before the first turn (24 November — ChatGPT chrome): orb, name, compose; chats in the left rail */
  const envCalmEmpty = !dock && shown && turns.length === 0 && !takingDown;
  const lunaProductEmpty = envCalmEmpty && onEnvPage;
  const composeExtras: MoreItem[] = [
    { label: listening ? 'Stop listening' : 'Talk into the box', hint: 'your words come up in the box', run: () => { if (listening) void stopListening(); else startListening(); } },
    { label: 'Voice conversation', hint: 'she listens, answers out loud and listens again', run: openVoice },
    ...(!hall ? [{ label: 'Conversation mode', hint: 'full screen — speak only', run: () => enterConversationMode({ ...(sid.current ? { conversationId: sid.current } : {}), ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(cur?.scope.projectId ? { projectId: cur.scope.projectId } : {}) }) }] : []),
  ];
  const noteMore: MoreItem[] = [
    { label: 'Talk through this note', run: openVoice },
    { label: roomOn ? 'Stop recording the room' : 'Record the room', hint: 'the words stay in the note; the sound is not kept', run: startRoom },
    { label: 'Take a photo', run: takePhoto },
    { label: 'Where I am', hint: (facts as WalkFacts | undefined)?.position ? placeSaid((facts as WalkFacts).position) : 'say or type the line or place', run: () => setPlaceOpen(o => !o) },
  ];
  const filedSubject = !!cur && (cur.id !== 'start' || !!cur.scope.lineId || !!cur.scope.projectId);
  const chatLocation = <LocationControl unfiledText={study ? 'Saved in Unfiled work' : 'No location chosen'} workspaceId={cur?.scope.lineId} may={!!session && !asking && (!projectHere || access.edit) && (!requestedThread || resumedThread.current === `${study?.id}:${requestedThread}`)} onPick={async workspaceId => { const cid = await ensure(); await placeLunaSubject(cid, cur?.id === 'start' ? undefined : cur?.id, workspaceId); }} />;
  const hintText = stopping ? 'Stopping…' : talkOn ? 'Say “yes, do it” or “not now”.' : 'Review the request above.';
  const showHint = !takingDown && !envCalmEmpty && (stopping || waitingCard);
  const hallWaiting = useMemo(() => {
    for (let i = turns.length - 1; i >= 0; i--) {
      const t = turns[i];
      if (t.kind !== 'reply') continue;
      const u = (t.used ?? []).find(x => x.status === 'waiting' && waits.current.has(x.callId));
      if (u) return { u, live: asking === t.id };
    }
    return undefined;
  }, [turns, asking]);
  const hallCard = hallWaiting
    ? <WriteCard u={hallWaiting.u} live={hallWaiting.live} hands={talkOn} onCard={(c, y) => answerCard(c, y)} />
    : undefined;
  const hallReply = useMemo(() => {
    for (let i = turns.length - 1; i >= 0; i--) {
      const tr = turns[i];
      if (tr.kind !== 'reply') continue;
      if (asking === tr.id && words.trim()) return words.trim();
      if (tr.text?.trim()) return tr.text.trim();
    }
    return '';
  }, [turns, asking, words]);
  useEffect(() => {
    if (!hall) return;
    if (hallReply.trim()) setHallGlass(hallReply.trim());
    else if (asking && (words.trim() || saying.trim())) setHallGlass((words.trim() || saying.trim()));
  }, [hall, hallReply, saying, asking, words]);
  const title = facts ? conversationTitle(facts, 'Luna') : start?.title ?? 'Luna';

  const keepOk = keep === 'held' || keep === 'away';
  const buttonOk = button === 'ready';
  /* MAKE IT from the panel — the same write card flow as the colleague's make_record: what it will do said first, Do it runs it
     through runCall confirmed, and what happened is kept on the conversation's actions */
  const makeFromPanel = {
    preview: (d: ColleagueDraft) => previewCall(ctx(), { id: uid(), name: 'make_record', input: { draftId: d.id } }),
    run: async (d: ColleagueDraft) => {
      const cid = sid.current;
      const callId = uid();
      const r = await runCall(ctx(), { id: callId, name: 'make_record', input: { draftId: d.id } }, { confirmed: true });
      if (r.ok) showWork(r.refs.find(x => x.kind === 'study'));
      if (cid) await appendAction(patchStudy, cid, { callId, name: 'make_record', title: 'Make it a record', status: r.ok ? 'done' : 'failed', says: r.ok ? r.says : r.why, refs: r.ok ? r.refs : [], at: Date.now() });
      return r;
    },
  };
  const drafts = facts?.drafts ?? [];
  /* a factory draft's buttons (keep, leave out, pick) go through the same door as the colleague's add_to_factory_draft */
  const actOn = (draftId: string, items: FactoryOp[]): Promise<CapResult> => runCall(ctx(), { id: uid(), name: 'add_to_factory_draft', input: { draftId, items } }, { confirmed: false });
  const canMakeFactory = !projectHere || canAt(access.level).edit;
  /* THE MEASUREMENT RUNNING in this conversation (capabilities/operate — confirmed once, then captured as said): its strip, review,
     undo and end are the same capabilities the colleague uses, pressed here with no AI */
  const measure = study ? runningMeasure(study) : undefined;
  const [reviewing, setReviewing] = useState(false);
  const undoEvent = async (eventId?: string) => { const r = await runCall(ctx(), { id: uid(), name: 'undo_capture', input: eventId ? { eventId } : {} }, { confirmed: false }); setSaid(r.ok ? { text: r.says } : { text: r.why, bad: true }); };
  const endMeasure = async () => { const r = await runCall(ctx(), { id: uid(), name: 'end_measurement', input: {} }, { confirmed: false }); setSaid(r.ok ? { text: r.says } : { text: r.why, bad: true }); if (r.ok) showWork(r.show); };
  const walkF = facts as (WalkFacts | undefined);
  /* the conversation's results, charts and reports (docs/CONVERSATIONAL-DATA.md) — drawn on the turns that made them */
  const [standingArt, setStandingArt] = useState<HtmlArtifact | undefined>();
  const conversationId = study?.id ?? id;
  const bornArts = useMemo(() => conversationId ? artifacts.filter(a => a.conversationId === conversationId) : [], [artifacts, conversationId]);
  useEffect(() => {
    if (work?.kind !== 'artifact') { setStandingArt(undefined); return; }
    let live = true;
    const load = () => { void artifactsInHand(ctx(), folderId).then(all => { if (live) setStandingArt(all.find(a => a.id === work.id)); }).catch(() => { if (live) setStandingArt(undefined); }); };
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [work, ctx, id, folderId]);
  const outs: Outs = useMemo(() => {
    const o = outputsOfConversation({ facts: (facts ?? {}) } as ToolStudy);
    const fromChat = htmlArtifactsOf({ facts: facts ?? {} });
    const map = new Map(fromChat.map(a => [a.id, a]));
    for (const a of bornArts) if (!map.has(a.id)) map.set(a.id, a);
    if (standingArt && !map.has(standingArt.id)) map.set(standingArt.id, standingArt);
    return { results: new Map(o.results.map(r => [r.id, r])), charts: new Map(o.charts.map(c => [c.id, c])), reports: o.reports, history: earlierDecks(facts), artifacts: [...map.values()], ...(me ? { by: me } : {}) };
  }, [facts, me, bornArts, standingArt]);
  const presentReport = useCallback((reportId: string) => {
    if (!sid.current) return;
    const rep = outs.reports.find(r => r.id === reportId);
    if (!rep) return;
    void setSessionFocus(patchStudy, sid.current, { reportId: rep.id, version: rep.version });
    nav(`/ai/present?c=${encodeURIComponent(sid.current)}&reportId=${encodeURIComponent(reportId)}`);
  }, [outs.reports]);
  /* the investigations agreed in this conversation (work_within, W3) — each with Stop */
  const agreedIds = (facts as { agreed?: string[] } | undefined)?.agreed ?? [];
  const agreed = projects.filter(p => agreedIds.includes(p.id)).map(p => ({ id: p.id, name: p.name }));
  /* the work in context (docs/LUNAR-ENVIRONMENT.md): once the conversation has begun on a line or a project, it comes into view beside her */
  const placed = !!(cur && (cur.scope?.lineId || cur.scope?.projectId || cur.scope?.problemId)) && turns.length > 0;
  const hasWork = placed || drafts.some(d => d.status === 'draft') || agreed.length > 0 || !!(cur && ((cur.points ?? []).length > 0 || (cur.notes ?? []).length > 0));
  const panelOpen = chosen !== null ? !chosen : (turns.length === 0 ? false : hasWork);
  const wide = !panelOpen;
  const toggleWide = () => {
    const next = !panelOpen;
    setChosen(!next);
    try { localStorage.setItem('fl-ai-wide', next ? '0' : '1'); } catch { /* this visit only */ }
  };
  /* Stop: the agreement withdrawn — the project, and every record inside it said yes to through it, ask again */
  const stopAgreed = async (pid: string) => {
    if (!study) return;
    const had = ((factsOfConversation((await getStudy(study.id)) as ToolStudy) as { authorised?: string[] }).authorised ?? []);
    const inside = new Set<string>([pid]);
    for (const x of had) if (x !== pid && (await getStudy(x))?.projectId === pid) inside.add(x);
    await patchStudy(study.id, c => ({ facts: { ...c.facts, agreed: ((c.facts as { agreed?: string[] }).agreed ?? []).filter(x => x !== pid), authorised: ((c.facts as { authorised?: string[] }).authorised ?? []).filter(x => !inside.has(x)) } as ToolStudy['facts'] }));
  };
  const workCtx = placed ? <WorkContext lineId={cur?.scope?.lineId} projectId={cur?.scope?.projectId} {...(cur?.scope?.machine ? { machine: cur.scope.machine } : {})} {...(cur?.scope?.problemId ? { problemId: cur.scope.problemId } : {})} open={href => { setCtxSheet(false); showWork({ kind: 'page', id: href, label: 'The work', href }); }} /> : null;
  const resumeForPhoto=()=>{
    if(!editorMounted.current||!voiceOn.current||ear.current||isSpeaking()||document.visibilityState!=='visible')return;
    setVNote('');vMove({type:'unmute'});startRef.current();
  };
  const pauseForPhoto = async () => {
    cancelReopen(); clearTurn(); cutSpeech();
    const live=ear.current;
    const inRoom=roomDown.current;
    roomDown.current=false;setRoomOn(false);setHearing('');
    if(!live)return false;
    vMove({type:'mute'});setVNote('Microphone paused for photos.');
    const restart=voiceOn.current && playbackEar.current!==live;
    const pending=(await stopListening()).trim();
    if(!takingDownRef.current||!pending||(!inRoom&&base.current.trim())||!noteKeeps(pending,todayISO())||walkControl(pending)||voiceCommand(pending))return restart;
    const cid=await ensure();
    await appendTurn(patchStudy,cid,{id:uid(),at:Date.now(),kind:'said',heard:pending,...(me?{who:me}:{})});
    if(typingRef.current.trim()===pending)setBox('');
    return restart;
  };
  const [walkPhoto,selectWalkPhoto]=useState('');
  const [reviewPhotos,setReviewPhotos]=useState(false);
  const walkCamera=takingDown&&(voice||storedWalk||turns.some(t=>t.kind==='photo'&&!t.struck))?
    <WalkCamera chosen={walkPhoto} pick={selectWalkPhoto} auto={reviewPhotos} enable={setReviewPhotos} talk={s=>void send(s)} turns={turns} ensure={ensure} save={addPhotos} pause={pauseForPhoto} resume={resumeForPhoto} voice={voice} listening={listening} quiet={walkMode!=='replying'}/>:null;
  const panel = <ContextPanel onRegister={(file, client) => { setCtxSheet(false); setDocPicked({ file, client, register: true }); }} onReadFile={(f, o, c) => pickDoc(f, o, c)} agreed={agreed} onStop={id => void stopAgreed(id)} cur={cur} parked={parked} sources={sources} places={places} nameOf={nameOf} onBack={t => void backTo(t)} {...(walkF?.position ? { here: walkF.position } : {})} trail={walkF?.walk ?? []} room={checkIn ? [] : facts?.room ?? []}
    drafts={drafts} make={makeFromPanel} act={actOn} canMakeFactory={canMakeFactory} onSay={x => { setBox(x); setCtxSheet(false); window.setTimeout(() => box.current?.focus(), 0); }} />;

  /* 24 November — at most four items, never the voice essay. Account and Sign out stay on the avatar. */
  const slimMenuItems: MoreItem[] = [
    { label: 'Settings', hint: 'voice, how you work, how AI Mode is used', run: () => setSettingsSheet(true) },
    ...(!takingDown && !envCalmEmpty ? [{ label: 'Chat details', run: () => setCtxSheet(true) }] : []),
    { label: 'Search records', hint: 'find a line, machine or saved result', run: openSearch },
    { label: 'Recent work', hint: 'lines and places you opened lately', run: () => setRecentSheet(true) },
  ];
  const galleryTurn = work?.kind === 'visuals' ? turns.find(t => t.id === work.id) : undefined;
  const savedArtifact = work?.kind === 'artifact' ? ((standingArt?.id === work.id ? standingArt : undefined) ?? outs.artifacts.find(a => a.id === work.id)) : undefined;
  const extraView = work?.kind === 'artifact'
    ? savedArtifact ? <ArtifactPreview key={savedArtifact.id} artifact={savedArtifact} cid={(savedArtifact as { conversationId?: string }).conversationId || sid.current || id || ''} context={ctx} visible={workOpen}
      onAddSource={(!projectHere || access.edit) ? ()=>setDashboardFlow(savedArtifact) : undefined}
      onMeasure={(result, measure) => { drilled.current = result && measure !== undefined ? { artifact: savedArtifact.id, result, measure } : undefined; }}
      onTalk={takingDown ? undefined : () => { if (voiceOn.current) void closeVoice(); else openVoice(); }} talking={voice} updating={workSays === 'Updating the dashboard…'} /> : <p>This file is no longer in Artifacts.</p>
    : work?.kind === 'visuals'
      ? galleryTurn ? <VisualWorkspace onBriefing={() => void send('Present these graphs', galleryTurn.id)} key={galleryTurn.id} turn={galleryTurn} request={requests.get(galleryTurn.id) ?? ''} outs={outs} conversationId={sid.current ?? id} onDashboard={document => void send(document ? 'Save HTML' : 'Turn these visuals into an HTML dashboard', galleryTurn.id)} /> : <p>These visuals are unavailable.</p>
      : undefined;
  const workPane = work && <WorkPane onReturnToDashboards={fromDashboardShelf && savedArtifact?.recipe ? ()=>navReplace(dashboardShelfHref(shelfFolder)) : undefined} work={work} extra={extraView} label={savedArtifact?.title} outs={outs} conversationId={sid.current ?? id} open={workOpen} conversationPane={hall} onClose={() => {
    if (work.kind === 'chart' || work.kind === 'visuals') returnedChart.current = { cid: sid.current ?? id, work };
    visualDismissed.current = true; setWorkOpen(false);
  }} onGone={() => { visualDismissed.current = true; setWork(null); setWorkOpen(false); setWorkSays(''); }} onPresent={presentReport} />;
  const headCalm = envCalmEmpty && title === 'Luna' && timers.running.length === 0 && !(work && !workOpen);
  const headBare = headCalm && !!barSlot;
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.ai[data-ai-slot="page"]');
    if (!root) return;
    /* work open on empty: drop the empty-hero layout so the pane is a column, not a strip under the orb */
    if (envCalmEmpty && !workOpen) root.dataset.aiEmpty = '';
    else delete root.dataset.aiEmpty;
  }, [envCalmEmpty, workOpen]);

  return (
    <>
      {roomDemo && <RoomDemoStage demo={roomDemo} onEdit={(editedMetric,readings)=>{clearDemoAdvance();setRoomDemo(cur=>cur && {...cur,playing:false,editedMetric,readings});}} busy={demoBusy} finish={()=>{
        clearDemoAdvance(); activeDemoRequest.current?.abort();
        stopSpeaking(); setRoomDemo(null);
        if (voiceOn.current) void closeVoice();
      }} respond={s=>void send(s)} voice={voice} listen={openVoice} pause={()=>{
        clearDemoAdvance(); cancelReopen(); clearTurn(); stopSpeaking(); voiceOn.current=false; setRoomDemo(cur=>cur && {...cur,playing:false});
        void stopListening(); setVoice(false); vMove({type:'close'});
      }}/>}
      <section className={'ai-main' + (wide ? ' is-wide' : '') + (hall && !(takingDown && !voice) ? ' is-hall' : '')} aria-label="The conversation" {...(hall ? { 'data-ai-hall-thread': '' } : {})}>
        {fromDashboardShelf && savedArtifact?.recipe && workOpen && !hall && <header className="luna-dashboard-companion">
          <LunaGlobe className="ai-head-av ai-orb" size="mark" state={asking ? 'thinking' : undefined}/><div><strong>Luna</strong><small>{savedArtifact.title}</small></div>
        </header>}
        {checkIn && !hall && <p className="ai-reminder" role="status">{checkIn}</p>}
        {/* on a phone her menu is in the frame's top bar (useLunaBarSlot): this row stays only while it has something of its own to
            say — a conversation's own title, a timer running, the work put away */}
        {takingDown ? <header className="luna-note-header">
          <button type="button" className="btn" data-note-end onClick={() => void endNote()} aria-label="Back to Notes"><Icon name="chevronLeft" size={18} />Notes</button>
          <h1>{title === 'Luna' ? 'New note' : title}</h1>
          <MoreMenu label="More" named="Note options" items={noteMore} />
        </header> : <header className={'ai-head' + (barSlot ? ' is-bar' : '') + (headBare ? ' is-bare' : '') + (headCalm && !barSlot ? ' is-calm' : '')}>
          <LunaGlobe className="ai-head-av ai-orb" state={asking ? 'thinking' : undefined} />
          <div className="ai-head-main">
            {title !== 'Luna' && <h1 className="ai-title" data-ai-title>{title}</h1>}
          </div>
          <div className="ai-head-acts">
            {timers.running.slice(0, 1).map(t => (
              <span key={t.id} className="ai-timer" role="timer" aria-label={`${t.label} — ${leftSaid(t.endsAt - timers.now)} left`} data-timer><Icon name="time" size={14} />{leftSaid(t.endsAt - timers.now)}<span className="ai-timer-l">{t.label}</span></span>
            ))}
            {work && !workOpen && <button type="button" className="btn ai-work-b" data-work-show onClick={() => setWorkOpen(true)}><Icon name="board" size="1.05em" />Show the work</button>}
            {dock && <button type="button" className="btn ai-full-b" data-luna-full onClick={dock.onFull} title="Luna full width, the conversations beside"><Icon name="arrowUp" size="1.05em" />Full screen</button>}
            {dock && <button type="button" className="btn ai-close-b" data-luna-close onClick={dock.onClose} aria-label="Put Luna away"><Icon name="close" size="1.05em" /></button>}
            {!headCalm && !listOn && !barSlot && <button type="button" className="btn ai-list-b" aria-pressed={listOn} onClick={() => onList(false)} title="Earlier conversations" data-ai-list-b><Icon name="list" size="1.05em" />Conversations</button>}
            {!headCalm && !listOn && <button type="button" className="btn ai-new-b" onClick={onNew} title="Start a new conversation"><Icon name="plus" size="1.05em" />New</button>}
            {!headCalm && <button type="button" className="btn ai-ctx-b" aria-pressed={panelOpen} onClick={toggleWide} title={panelOpen ? 'Put the side panel away' : 'Side panel — context and work'} data-ai-ctx-b>
              <Icon name="board" size="1.05em" />{panelOpen ? 'Hide panel' : 'Side panel'}
            </button>}
            {!headCalm && !barSlot && <MoreMenu label="More" named="More options" items={slimMenuItems} />}
          </div>
        </header>}
        {!takingDown && barSlot && createPortal(
          <span className="ai-head-acts nv-luna-acts" data-luna-menu>
            <MoreMenu label="More" named="More options" icon={<Icon name="more" size={20} />} cls="nv-luna-b luna-options" items={slimMenuItems} />
          </span>, barSlot)}
        {boardChat&&shown&&viewer===boardChat.owner&&study?.id===boardChat.cid&&customerKey(customer)===customerKey(boardChat.client)&&
          <MyWork owner={viewer} client={boardChat.client} fromChat={boardChat.request} onReturn={()=>setBoardChat(undefined)}
            onWalk={()=>onPartner?.({words:'Start a line walk',voice:true,tapped:true})} onFile={()=>pickFrom(docIn.current)}
            onAsk={prompt=>{if(!typingRef.current.trim())setBox(prompt);window.setTimeout(()=>box.current?.focus(),0);}}/>}
        {!envCalmEmpty && !takingDown && filedSubject && chatLocation}
        {/* WHAT CHANGED WHILE YOU WERE AWAY (21 November, docs/LUNA-AGENT.md G2): she looks at her linked files by herself when she is
            opened, and says the ones that have changed — never asked */}
        <KeepUpNews onRead={(f, o, c) => pickDoc(f, o, c)} onShow={s => void showChanged(s)} />
        {(!lunaProductEmpty || folderId) && <StandsNews onShow={item => void showStands(item)} />}
        {reminders.due.map(r => (
          <p key={r.id} className="ai-rung" role="alert" data-luna-reminder-due>Reminder — {r.what}. <button type="button" className="linkish" onClick={() => reminders.dismiss(r.id)}>OK</button></p>
        ))}
        {reminders.upcoming.slice(0, 3).map(r => (
          <p key={r.id} className="sub ai-reminder" data-luna-reminder>I'll remind you {niceDay(r.due, { weekday: 'short' })} — {r.what}. <button type="button" className="linkish" onClick={() => reminders.dismiss(r.id)}>Cancel</button></p>
        ))}
        <ServerJobNews conversationId={sid.current ?? id ?? study?.id} ctx={ctx} run={async call => {
          const r = await runCall(ctx(), call, { confirmed: false });
          return r.ok ? { id: call.id, ok: true, says: r.says, ...(r.data !== undefined ? { data: r.data } : {}) } : { id: call.id, ok: false, says: r.why };
        }} onMerged={mergeServerJob} />
        <StandingDigestNews chat={study} lineId={cur?.scope.lineId} folderId={folderId} owner={session?.user.id} onShow={showDigest} />
        {measure && <MeasureStrip m={measure} onUndo={() => void undoEvent()} onReview={() => setReviewing(true)} onEnd={() => void endMeasure()} onShow={() => setWorkOpen(true)} />}
        {timers.ended.map(t => (
          <p key={t.id} className="ai-rung" role="alert" data-timer-ended>The timer for “{t.label}” has ended. <button type="button" className="linkish" onClick={() => timers.dismiss(t.id)}>Dismiss</button></p>
        ))}
        {/* THE PHONE'S STRIP: what it is on now, and what is parked — the context panel in a sheet */}
        {!envCalmEmpty && !takingDown && (filedSubject || parked.length > 0 || agreed.length > 0 || drafts.length > 0 || sources.length > 0) && (
          <button type="button" className="ai-strip" onClick={() => setCtxSheet(true)} aria-label="What this conversation is on, and what is parked">
            <span className="ai-strip-l">Now on</span>
            <b className="ai-strip-t">{cur?.title ?? 'Conversation details'}</b>
            {parked.length > 0 && <span className="ai-strip-p">{parked.length} parked</span>}
            <Icon name="chevronDown" size={14} />
          </button>
        )}

        {threads.length>1&&<p className="sub">Conversation history · all subjects</p>}
        <ol className="ai-turns" ref={scroller} aria-label="The conversation" aria-live="polite"
          onScroll={e=>trackPosition(e.currentTarget)}>
          {turns.length === 0 && !takingDown && (
            <li className="ai-empty">
              <LunaGlobe className={'ai-empty-av ai-orb is-big is-alive' + (lunaProductEmpty ? ' is-hero' : '')} size={lunaProductEmpty ? 'stage' : 'mark'} />

              {lunaProductEmpty && !folderId && <AssociateHome designRef={designDoor} workspaceRequest={workspaceRequest} onWalk={()=>onPartner?.({words:'Start a line walk',voice:true,tapped:true})} onFile={()=>pickFrom(docIn.current)} onAsk={prompt=>{if(!typingRef.current.trim())setBox(prompt);window.setTimeout(()=>box.current?.focus(),0);}} owner={session?.user.id||''} key={dashboardCustomer} email={email} preferred={chosenName}/>}
              {lunaProductEmpty && (
                <div className="luna-home-lenses" data-home-walk>
                  <button type="button" className="luna-dashboard-entry" onClick={()=>nav(dashboardShelfHref(folderId))}>
                    <Icon name="board" size={22}/><span><b>Dashboards</b></span>
                  </button>
                  <WalkButtons startLabel="Walk notes" last={walks.find(w => w.id !== sid.current)} onStart={() => onWalkWords?.('start a walk')} onContinue={w => onResumeWalk?.(w)} />
                  {walks.length > 1 && <button type="button" className="linkish luna-home-walknotes" data-walk-notes-link onClick={() => nav('/ai/walks')}>All walks ({walks.length})</button>}
                </div>
              )}
              {lastChat && !study && lastChat.id !== sid.current && !(lunaProductEmpty && lastChat.id === walks[0]?.id) && <ContinueChip chat={lastChat} onContinue={() => resumeConversation(lastChat.id, voiceOn.current)} />}
            </li>
          )}
          {turns.flatMap((t, i) => withNoteDay(turns, takingDown, i, t.kind === 'reply'
            ? <ReplyTurn key={t.id} request={requests.get(t.id) ?? ''} conversationId={sid.current} actionContext={{workspaceId:t.actionScope ? t.actionScope.lineId : study?.workspaceId,projectId:t.actionScope ? t.actionScope.projectId : study?.projectId}} outs={outs} onTrack={yes => void send(yes ? 'Track this dashboard' : 'Keep a snapshot', t.id)} onDashboard={document => void send(document ? 'Save HTML' : 'Turn these visuals into an HTML dashboard', t.id)} activeGallery={workOpen && work?.kind === 'visuals' && work.id === t.id && !hall} onPresent={presentReport} onShow={r => { setCtxSheet(false); showWork(r); }} t={t} here={asking === t.id} words={asking === t.id ? words : ''} {...(asking === t.id && cur?.job ? { job: cur.job } : {})} live={waits.current} hands={talkOn} onCard={(c, y) => answerCard(c, y)} onMakerRate={onMaker} onSuggest={x => chooseSuggestion(t, x)} onAgain={() => sid.current && void ask(sid.current)} />
            : <PersonTurn cid={sid.current} key={t.id} t={t} label={labels.get(t.id)} />))}
          {receipt&&receipt.cid===sid.current&&receipt.owner===session?.user.id&&receipt.client===dashboardCustomer&&
            turns[turns.length-1]?.text===receipt.words&&<li><button type="button" className="btn" onClick={async e=>{
              const source=e.currentTarget;
              const proof=await filedProof(receipt.owner,receipt.client,receipt.key).catch(()=>undefined);
              if(!source.isConnected)return;
              if(proof)showProof(document,[proof]);
              else showProof(document,[{name:'Finding unavailable',excerpt:'Reopen Evidence and check the current customer.'}]);
            }}>Open saved finding</button></li>}
        </ol>

        <div className={'ai-compose' + (listening ? ' is-on' : '')} data-ai-compose role="group" aria-label={takingDown ? 'Note' : 'Ask Luna'}>
          {said && <p className={'sub ai-said' + (said.bad ? ' is-r' : '')} role="status">{said.text}</p>}
          {roomOn && (
            <p className="ai-state is-listening" role="status" data-note-room-status><span className="ai-pulse" aria-hidden />{TAKING_DOWN}<span className="sub"> the words stay in the note. The sound is not kept.</span></p>
          )}
          {roomOn && hearing.trim() && <p className="sub" data-note-hearing>{hearing}</p>}
          {listening && !voice && !roomOn && (
            <p className="ai-state is-listening" role="status" data-ai-listening><span className="ai-pulse" aria-hidden />{takingDown ? 'Taking this down' : 'Listening…'}<span className="sub">{takingDown ? ' it stays in the note' : ' what you say comes up in the box'}</span>
              <button type="button" className="linkish ai-dict-x" data-dictate-cancel onClick={() => { const e = ear.current; ear.current = null; e?.abort(); setListening(false); stopQuiet(); if (voiceRef.current.soundOn) earcon('stop'); setBox(base.current); }}>Cancel</button>
              <button type="button" className="linkish" data-dictate-done onClick={() => void stopListening()}>Done</button>
            </p>
          )}
          {!listening && speaking && (
            <p className="ai-state is-speaking" role="status" data-ai-speaking>
              <Icon name="spark" size={13} />Speaking…
              <button type="button" className="linkish" onClick={() => { stopSpeaking(); if (talkOn) startListening(); }}>{talkOn ? 'Stop and talk' : 'Stop'}</button>
            </p>
          )}
          {!voice && walkCamera}
          {takingDown && roomOn && !voice && (
            <LiveWalkBar mode={walkMode} onStop={() => void pressWalkRef.current('Luna stop', true)} onContinue={() => void pressWalkRef.current('Luna continue', false)} onPhoto={() => camIn.current?.click()} />
          )}
          {handable && <button type="button" className="btn" data-hand-over disabled={handing} onClick={handOverPress}><Icon name="download" size="1em" />Hand over report</button>}
          {takingDown && placeAsk && (
            <div className="note-where" data-note-place-offer role="group" aria-label="Keep this place">
              <p className="sub">Keep “{placeAsk}” as where I am?</p>
              <div className="note-acts">
                <button type="button" className="btn btn-primary" data-note-place-yes onClick={() => keepPlace(placeAsk, false)}>Yes</button>
                <button type="button" className="btn" data-note-place-no onClick={() => setPlaceAsk(null)}>Not now</button>
              </div>
            </div>
          )}
          {takingDown && !placeOpen && !!walkF?.position && <p className="sub" data-note-place>At: {placeSaid(walkF.position) || 'A place not named'}</p>}
          {takingDown && placeOpen && (
            <form className="note-where" data-note-where onSubmit={e => { e.preventDefault(); markPlace(); }}>
              {walkF?.position && <p className="sub" data-note-place>Last place: {placeSaid(walkF.position) || 'A place not named'}</p>}
              <label>
                <span className="sub">Where I am</span>
                <input value={where} maxLength={120} placeholder="The filler" aria-label="Where I am" onChange={e => setWhere(e.target.value)} />
              </label>
              <button type="submit" className="btn" data-note-place-set disabled={!where.trim()}>Keep this place</button>
            </form>
          )}
          <form className="ai-type" onSubmit={e => { e.preventDefault(); if (canSend) void send(); }}>
            <input ref={photoIn} type="file" accept="image/*" multiple hidden aria-label="Choose photos" onChange={e => { void addPhotos([...(e.target.files ?? [])]).catch(()=>setSaid({text:'Could not save the photo. Check the note and retry.',bad:true})); e.target.value = ''; }} />
            <input ref={camIn} type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo with the camera" onChange={e => { void addPhotos([...(e.target.files ?? [])]).catch(()=>setSaid({text:'Could not save the photo. Check the note and retry.',bad:true})); e.target.value = ''; }} />
            <MicrosoftPicker open={msPick} guest={microsoftAsked && liveRoute.query.get('guest') === '1'} onClose={() => { setMsPick(false); if (microsoftAsked) navReplace('/ai'); }} onPick={(f, o) => pickDoc(f, o)} onPickMany={picks => readWorkbookFiles(picks)} />
            {whose && <WhoseSheet customers={whose.customers} onClose={() => { setWhose(null); setImported('Nothing was connected — a file is connected to a customer.'); }} onPick={c => { const go = whose.go; setWhose(null); go(c); }} />}
            {dashboardFlow && <DashboardSourceSheet key={JSON.stringify([session?.user.id,dashboardCustomer])} visible={shown} artifact={dashboardFlow === 'new' ? undefined : dashboardFlow} context={async()=>({...ctx(),conversationId:(dashboardFlow !== 'new' && (dashboardFlow as {conversationId?:string}).conversationId) || await ensure()})} onClose={()=>{
              setDashboardFlow(null);
              if (dashboardFlow==='new' && dashboardReturn.current) navReplace(dashboardShelfHref(dashboardReturn.current.folder));
              dashboardReturn.current=undefined;
            }} onDone={a=>{
              if (dashboardFlow==='new' && dashboardReturn.current) {
                const from=dashboardReturn.current;dashboardReturn.current=undefined;
                setDashboardFlow(null);
                navReplace(dashboardWorkHref({id:a.id,conversationId:sid.current,folderId},from.folder));
                return;
              }
              setDashboardFlow(null); showWork(artifactRef(a.id,a.title),{says:'Dashboard saved in Artifacts.'});
            }}/>}
            <ConnectSheet open={connect} onClose={() => { setConnect(null); if (linkAsked) navReplace('/ai'); }} onPick={(f, o) => pickDoc(f, o)} onMicrosoft={() => { setConnect(null); setMsPick(true); }} />
            <input ref={docIn} type="file" accept=".csv,.tsv,.pdf,.docx,.txt,.md,.xlsx,.xlsm,.xls,.xlsb,text/csv,text/tab-separated-values,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12,application/vnd.ms-excel.sheet.binary.macroEnabled.12,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*" hidden multiple aria-label="Choose a factory document" onChange={e => { pickDocs([...(e.target.files ?? [])]); e.target.value = ''; }} />
            {wb && (
              <div className="ai-imported ai-wb" data-workbook={wb.p ? 'reading' : wb.bad ? 'failed' : 'read'} role="status">
                {wb.p
                  ? <><span>Reading “{wb.name}” — <b data-workbook-pct>{Math.min(99, Math.floor((wb.p.done / Math.max(1, wb.p.total)) * 100))}%</b></span> <button type="button" className="b ghost" data-workbook-stop onClick={stopWorkbook}>Stop</button></>
                  : <><span data-workbook-said>{wb.said}</span> <button type="button" className="b ghost" aria-label="Close" onClick={() => { setWb(null); setAttachAbilities(null); }}>×</button></>}
              </div>
            )}
            {attachAbilities && !wb?.p && <ConnectionAbilities kind={attachAbilities} />}
            {imported && <p className="ai-imported" data-imported role="status">{imported} <button type="button" className="b ghost" aria-label="Close" onClick={() => setImported(null)}>×</button></p>}
            {resumeText && !customer && !typing && !listening && !voice && !roomOn && !takingDown &&
              <button type="button" className="linkish" onClick={() => {
                if (tabQuestion.current && !typingRef.current && !voiceOn.current) {
                  setBox(recoverQuestion(tabQuestion.current), true);
                  box.current?.focus();
                }
              }}>Continue typing</button>}
            {handoff.saved && !typing && !listening && !roomOn &&
              <button type="button" className="linkish" onClick={() => { setBox(handoff.saved, true); box.current?.focus(); }}>Continue typing · {handoff.saved.slice(0,48)}</button>}
            {handoff.error ? <small role="alert">Check other tabs and storage before leaving this draft.</small> :
              (typedQuestion.current || handoff.sync.delivery==='conflict') &&
              <DraftStatus {...handoff.sync} resolved={text=>setBox(text,true)}/>}
            <div className="ai-box-wrap">
              <textarea ref={box} className="ai-box" disabled={loadingScope} aria-busy={loadingScope} rows={1} value={typing} maxLength={4000}
                placeholder={loadingScope ? 'Opening conversation…' : roomOn || !listening ? (takingDown ? 'Write a line…' : fromDashboardShelf && savedArtifact?.recipe ? 'Ask Luna about this dashboard…' : 'Ask Luna…') : (takingDown ? 'Taking this down…' : 'Listening — talk…')} aria-label={takingDown ? 'Write a line' : 'Ask Luna'}
                onChange={e => { const er = ear.current; if (er && !roomDown.current) { ear.current = null; er.abort(); setListening(false); stopQuiet(); } stopSpeaking(); spoken.current = false; setBox(e.target.value, true); }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia?.('(pointer: fine)').matches) { e.preventDefault(); if (canSend) void send(); } }} />
            </div>
            <div className="ai-tools">
              <div className="ai-attach" ref={attachRef}>
                <button type="button" className={'ai-tb ai-plus' + (attach ? ' is-on' : '')} aria-haspopup="menu" aria-expanded={attach}
                  aria-label="Add — a photo or a factory document" title="Add a photo or a factory document" onClick={() => setAttach(a => !a)}>
                  <Icon name="plus" size="1.3em" />
                </button>
                {attach && (
                  <div className="ai-attach-m" role="menu" aria-label="Add to the conversation" data-attach-menu>
                    {(!projectHere || access.edit) && <button type="button" role="menuitem" className="ai-attach-i" onClick={()=>{setAttach(false);setDashboardFlow('new');}}><span className="ai-attach-ic"><Icon name="board" size="1.15em"/></span><b>Make a dashboard</b></button>}
                    <button type="button" role="menuitem" className="ai-attach-i" data-take-photo data-camera onClick={takePhoto}>
                      <span className="ai-attach-ic"><Icon name="camera" size="1.15em" /></span><span><b>Take a photo</b><span className="sub">with this device’s camera</span></span>
                    </button>
                    <button type="button" role="menuitem" className="ai-attach-i" onClick={() => pickFrom(photoIn.current)}>
                      <span className="ai-attach-ic"><Icon name="photo" size="1.15em" /></span><span><b>Photos</b><span className="sub">one or several from your pictures</span></span>
                    </button>
                    <button type="button" role="menuitem" className="ai-attach-i" data-add-doc onClick={() => pickFrom(docIn.current)}>
                      <span className="ai-attach-ic"><Icon name="document" size="1.15em" /></span><span><b>A file or spreadsheet</b><span className="sub">Excel or CSV figures to ask about — several months at once — or a factory document (PDF, Word)</span></span>
                    </button>
                    {/* CONNECT — ONE ROW for everything that is not on this device (21 November — Rowland: "I should just have one click,
                        one button. Connect. And then what am I connecting to? And I connect."). It was two rows — Connect to Microsoft
                        (20 November) and A link to a file — each explaining itself; the sheet asks the one question instead
                        (colleague/ConnectSheet): a link, or Microsoft 365 */}
                    <button type="button" role="menuitem" className="ai-attach-i" data-connect-open onClick={() => { setAttach(false); setConnect('choose'); }}>
                      <span className="ai-attach-ic"><Icon name="cloud" size="1.15em" /></span><span><b>Connect</b><span className="sub">to a file by its link, or to SharePoint and OneDrive</span></span>
                    </button>
                  </div>
                )}
              </div>
              <button type="button" className="ai-tb quick-photo" aria-label="Take a photo" onClick={takePhoto}><Icon name="camera" size={21}/></button>
              <span className="ai-tools-gap" />
              <button type="button" className={'ai-tb ai-mic ai-mic-bar' + (listening ? ' is-on' : '')} aria-pressed={listening}
                aria-label={listening ? 'Stop listening' : 'Talk into the box'} title={listening ? 'Stop listening' : 'Talk into the box'}
                onClick={() => { if (listening) void stopListening(); else startListening(); }}>
                <Icon name={listening ? 'stop' : 'mic'} size="1.25em" />
              </button>
              {(!takingDown||!!walk||turns.some(t=>t.kind==='photo')) && <button type="button" className="ai-tb ai-voice" aria-label="Voice conversation" title="Talk with Luna — she listens, answers out loud and listens again" onClick={openVoice} data-voice-open>
                <Icon name="wave" size="1.25em" /><span className="ai-voice-l">Talk</span>
              </button>}
              {!hall && !takingDown && <button type="button" className="ai-tb ai-conversation" aria-label="Conversation mode" title="Conversation mode — full screen, speak only" onClick={() => enterConversationMode({ ...(sid.current ? { conversationId: sid.current } : {}), ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(cur?.scope.projectId ? { projectId: cur.scope.projectId } : {}) })} data-conversation-open><Icon name="spark" size="1.25em" /></button>}
              <span className="ai-compose-more-wrap"><MoreMenu label="More" cls="ai-compose-more" named="More ways to talk to Luna" items={composeExtras} /></span>
              {asking
                ? <button type="button" className="ai-send is-stop" aria-label="Stop" title="Stop — Luna stops where she is; what she has done is kept" disabled={stopping}
                    onMouseDown={event => {
                      if (document.activeElement === box.current && typingRef.current.trim()) event.preventDefault();
                    }}
                    onClick={stopNow} data-ai-stop><Icon name="stop" size="1.25em" /></button>
                : <button type="submit" className="ai-send" aria-label="Send" title="Send" disabled={!canSend}><Icon name="arrowUp" size="1.25em" /></button>}
            </div>
          </form>
          {showHint && <p className="sub ai-hint" aria-live="polite">{hintText}</p>}
        </div>
      </section>
      <aside className={`ai-ctx${drafts.length > 0 || agreed.length > 0 ? ' is-building' : ''}`} aria-label="What this conversation is on">{workCtx}{panel}</aside>
      {!hall && libraryClip && <LibraryPlayer key={libraryClip.id} item={libraryClip} onClose={() => setLibraryClip(null)} />}
      {!hall && workPane}
      <Sheet open={reviewing} onClose={() => setReviewing(false)} title={measure ? `${measure.label} — what has been captured` : 'What has been captured'}>
        {measure && <MeasureReview m={measure} onUndo={id => void undoEvent(id)} />}
      </Sheet>
      <Sheet open={ctxSheet} onClose={() => setCtxSheet(false)} title="Chat details">{!takingDown && !filedSubject && study && chatLocation}{workCtx}{panel}</Sheet>
      <Sheet open={recentSheet} onClose={() => setRecentSheet(false)} title="Recent work">
        <EnvStart plain onAsk={x => { setRecentSheet(false); setBox(x); window.setTimeout(() => box.current?.focus(), 0); }} onOpen={(href, label) => { setRecentSheet(false); showWork({ kind: 'page', id: href, label, href }); }} />
      </Sheet>
      {prefsSheet && <PreferencesSheet open={prefsSheet} onClose={() => setPrefsSheet(false)} />}
      <Sheet open={settingsSheet} onClose={() => setSettingsSheet(false)} title="Settings">
        {talkOn && (<p className="ai-floor" data-ai-floor aria-live="polite">
            {keepSaid(keep) && <span className={'ai-floor-i' + (keep === 'held' || keep === 'away' ? '' : ' is-a')} data-keep={keep}><Icon name={keepOk ? 'check' : 'warning'} size={13} />{keepSaid(keep)}</span>}
            {buttonSaid(button) && <span className={'ai-floor-i' + (button === 'ready' ? '' : ' is-a')} data-button={button}><Icon name={buttonOk ? 'check' : 'warning'} size={13} />{buttonSaid(button)}</span>}
          </p>)}
        <SheetRow label="How I work" hint="what Luna always knows about how you work" onClick={() => { setSettingsSheet(false); setPrefsSheet(true); }} />
        <SheetRow label="Contacts" hint="people you email a report to — not app users" onClick={() => { setSettingsSheet(false); nav('/ai/contacts'); }} />
        {canSpeak() && <SheetRow label="Speak replies" value={speakOn ? 'On' : 'Off'} onClick={() => { if (speakOn) stopSpeaking(); setSpeakOn(!speakOn); }} />}
        <SheetRow label="Conversation" value={talkOn ? 'On' : 'Off'} hint="she listens after each reply" onClick={() => { setTalkOn(!talkOn); if (!talkOn && !speakOn && canSpeak()) setSpeakOn(true); }} />
        <SheetRow label="Sounds" value={soundOn ? 'On' : 'Off'} onClick={() => setSoundOn(!soundOn)} />
        <SheetRow label="How AI Mode is used" onClick={() => { setSettingsSheet(false); nav('/ai/usage'); }} />
        <SheetRow label="Conversation mode" hint="full screen — speak only" onClick={() => { setSettingsSheet(false); enterConversationMode({ ...(sid.current ? { conversationId: sid.current } : {}), ...(cur?.scope.lineId ? { lineId: cur.scope.lineId } : {}), ...(cur?.scope.projectId ? { projectId: cur.scope.projectId } : {}) }); }} />
        <SheetRow label="Before you walk the floor" onClick={() => { setSettingsSheet(false); void runCheck(); }} />
        <ProviderSetting open={settingsSheet} />
      </Sheet>
      <FactoryDocSheet picked={docPicked} onClose={() => setDocPicked(null)} read={readDoc} lines={lines} lineId={cur?.scope.lineId} keep={keepDoc} />
      {camera && createPortal(<VideoRecorder start="photo" photoOnly onPhoto={b => void addPhotos([b]).catch(()=>setSaid({text:'Could not save the photo. Check the note and retry.',bad:true}))} onCapture={() => undefined} onClose={() => setCamera(false)} />, document.body)}
      {voice && (hall ? (
        <ConversationMode walkCamera={walkCamera || (!takingDown&&<VoicePhoto save={addPhotos} pause={pauseForPhoto} resume={resumeForPhoto}/>)} takingDown={takingDown} work={workOpen ? workPane : undefined} preview={work && !workOpen ? <button type="button" className="btn" onClick={() => setWorkOpen(true)}>Open {work.label}</button> : undefined} state={vState} title={title} heard={listening ? typing : ''} saying={saying} reply={checkIn || hallGlass || hallReply || saying} note={vNote} route={route} prefs={vPrefs} setPrefs={setVPrefs}
          heardTick={heardTick} cardWaiting={waitingCard} card={hallCard}
          artifact={(work || workSays.trim()) ? {
            work,
            preview: workSays || work?.label || '',
            open: workOpen && !!work,
            onOpen: () => setWorkOpen(true),
            onClose: () => setWorkOpen(false),
            onDismiss: () => { setWorkSays(''); if (!workOpen) setWork(null); },
            onPresent: presentReport,
          } : undefined}
          thread={<ol className="ai-turns" aria-label="The conversation">{turns.flatMap((t, i) => withNoteDay(turns, takingDown, i, t.kind === 'reply'
            ? <ReplyTurn key={t.id} request={requests.get(t.id) ?? ''} conversationId={sid.current} actionContext={{ workspaceId: t.actionScope ? t.actionScope.lineId : study?.workspaceId, projectId: t.actionScope ? t.actionScope.projectId : study?.projectId }} outs={outs} onTrack={yes => void send(yes ? 'Track this dashboard' : 'Keep a snapshot', t.id)} onDashboard={document => void send(document ? 'Save HTML' : 'Turn these visuals into an HTML dashboard', t.id)} activeGallery={workOpen && work?.kind === 'visuals' && work.id === t.id && !hall} onPresent={presentReport} onShow={r => { setCtxSheet(false); showWork(r); }} hallThread t={t} here={asking === t.id} words={asking === t.id ? words : ''} {...(asking === t.id && cur?.job ? { job: cur.job } : {})} live={waits.current} hands={talkOn} onCard={(c, y) => answerCard(c, y)} onMakerRate={onMaker} onSuggest={x => chooseSuggestion(t, x)} onAgain={() => sid.current && void ask(sid.current)} />
            : <PersonTurn cid={sid.current} key={t.id} t={t} label={labels.get(t.id)} />))}</ol>}
          onTap={voiceTap} onInterrupt={voiceInterrupt} onMute={voiceMute}
          onChat={() => void closeVoice(true)} onEnd={takingDown ? endNote : () => void closeVoice()} />
      ) : (
        <VoiceMode turns={turns} saveMarks={async(id,pins)=>{
          const conversation=await ensure();
          await changeTurn(patchStudy,conversation,id,row=>({...row,pins}));
        }} walkCamera={walkCamera || (!takingDown&&<VoicePhoto save={addPhotos} pause={pauseForPhoto} resume={resumeForPhoto}/>)} takingDown={takingDown} state={vState} title={title} heard={listening ? typing : ''} saying={saying} note={vNote} route={route} prefs={vPrefs} setPrefs={setVPrefs}
          heardTick={heardTick} cardWaiting={waitingCard} onTap={voiceTap} onInterrupt={voiceInterrupt} onMute={voiceMute}
          onChat={() => void closeVoice(true)} onEnd={takingDown ? endNote : () => void closeVoice()} bar={!!dock || !shown} />
      ))}
      <Sheet open={checking !== null} onClose={() => setChecking(null)} title="Before you walk the floor">
        <div className="ai-check-in" data-floor-check>
          <p className="sub">{FLOOR_LIMIT}</p>
          {checking === 'running' ? <p className="sub" role="status">Checking this phone…</p> : (
            <ul className="ai-checks">
              {(checking ?? []).map(c => (
                <li key={c.key} className={'ai-checks-i' + (c.ok ? ' is-g' : ' is-a')} data-check={c.key} data-ok={c.ok ? 'yes' : 'no'}>
                  <Icon name={c.ok ? 'check' : 'warning'} size={15} />
                  <span><b>{c.label}</b><span className="sub">{c.said}</span></span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn" disabled={checking === 'running'} onClick={() => void runCheck()}>Check again</button>
        </div>
      </Sheet>
    </>
  );
}

/* ================================================================ the turns */

/* AN ANSWER'S WORDS — paragraphs, lists of lines starting "- " or "1.", **bold**; drawn by React, never as HTML */
/** `growing`: the words still being written — not yet checked (their figures are checked once the reply is complete). */
const Words = memo(function Words({ text, check, growing }: { text: string; check?: readonly string[]; growing?: boolean }) {
  const parts: ({ list: string[]; ordered: boolean } | { para: string })[] = [];
  for (const line of text.split('\n')) {
    const item = /^\s*([-•*]|\d+[.)])\s+(.*)$/.exec(line);
    const last = parts[parts.length - 1];
    if (item) {
      const ordered = /\d/.test(item[1]);
      if (last && 'list' in last && last.ordered === ordered) last.list.push(item[2]); else parts.push({ list: [item[2]], ordered });
    } else if (line.trim()) { if (last && 'para' in last && last.para) last.para += `\n${line}`; else parts.push({ para: line }); }
    else parts.push({ para: '' });
  }
  /* a figure to check marked where it stands — the words kept, the mark saying why */
  const marked = (t: string, k: string | number) => (check?.length ? markFigures(t, check).map((x, j) => (x.check ? <mark key={`${k}-${j}`} className="ai-fig-check" data-ai-fig-check title="Not in Luna’s working or what you said — check this">{x.text}</mark> : x.text)) : t);
  const bold = (t: string) => /^https?:\/\/[^\s<>]+$/i.test(t)
    ? <a href={t} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: 'anywhere' }}>{t}</a>
    : t.split(/(\*\*[^*]+\*\*)/g).map((x, i) => (x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <b key={i}>{marked(x.slice(2, -2), i)}</b> : <span key={i}>{marked(x, i)}</span>));
  return (
    <div className="ai-words" {...(growing ? { 'data-ai-growing': '', 'data-ai-unchecked': '' } : {})}>
      {parts.filter(p => !('para' in p) || p.para).map((p, i) => ('list' in p
        ? (p.ordered ? <ol key={i}>{p.list.map((x, j) => <li key={j}>{bold(x)}</li>)}</ol> : <ul key={i}>{p.list.map((x, j) => <li key={j}>{bold(x)}</li>)}</ul>)
        : <p key={i}>{bold(p.para)}</p>))}
    </div>
  );
});

const PersonTurn = memo(function PersonTurn({ t, label, cid }: { cid?:string | null; t: ColleagueTurn; label?: string }) {
  const url = useBlobUrl(t.media?.blobKey);
  const wt = t as WalkTurn;
  const w = (t.text ?? t.heard ?? '').trim();
  return (
    <li className={'ai-turn is-person' + (t.struck ? ' is-struck' : '')} data-turn={t.id} data-kind={t.kind}>
      <span className="ai-meta">{t.who ?? 'You'} · {hhmm(t.at)}{t.kind === 'said' ? ' · said' : ''}{label ? <> · <b>{label}</b></> : null}</span>
      <div className="ai-bubble">
        {t.kind === 'photo' && (url ? <img className="ai-photo" src={url} alt={t.text || `Photo ${label ?? ''}`} /> : <span className="sub">The photo is on another device.</span>)}
        {url && t.kind==='photo' && !t.struck && <MarkPhoto src={url} pins={t.pins}
          save={cid ? pins=>changeTurn(patchStudy,cid,t.id,row=>({...row,pins})) : undefined}/>}
        {w && <p>{w}</p>}
        {/* where it was taken and what it is filed to (10 November, docs/FACTORY-WALK.md) */}
        {t.kind === 'photo' && (wt.where || wt.filed?.length) ? (
          <p className="ai-photo-at" data-photo-at>{wt.where ? <>Taken at {placeSaid(wt.where)}</> : null}{wt.filed?.length ? <>{wt.where ? ' · ' : ''}Filed to {wt.filed.map(l => l.label).join(', ')}</> : null}</p>
        ) : null}
      </div>
    </li>
  );
});

const KEY_WORD: Record<string, string> = {
  words: 'What', title: 'Title', name: 'Name', machine: 'Machine', priority: 'Priority', how: 'How it is known', owner: 'Who', due: 'By',
  status: 'Where it stands', latest: 'Latest', method: 'Method', key: 'Calculator', minutes: 'Minutes', label: 'For',
};
const STATUS_WORD: Record<string, string> = { todo: 'Open', doing: 'Under way', done: 'Closed' };

/** A write's inputs as the card shows them — words, not ids. */
function cardRows(input: Record<string, unknown> | undefined): { k: string; v: string }[] {
  if (!input) return [];
  return Object.entries(input).flatMap(([k, v]) => {
    if (!(k in KEY_WORD) || v === undefined || v === null || v === '') return [];
    const s = typeof v === 'string' ? (k === 'status' ? STATUS_WORD[v] ?? v : k === 'how' || k === 'priority' ? v[0].toUpperCase() + v.slice(1) : v) : typeof v === 'number' ? String(v) : Array.isArray(v) ? v.join(', ') : '';
    return s ? [{ k: KEY_WORD[k], v: s }] : [];
  });
}

function RefChips({ refs: all, label = 'Records' }: { refs: readonly CapRef[]; label?: string }) {
  const refs = all.filter(r => r.kind !== 'chart' && r.kind !== 'convreport' && r.kind !== 'result' && r.kind !== 'artifact');
  if (!refs.length) return null;
  return (
    <span className="ai-refs" role="group" aria-label={label}>
      {uniqueRefs(refs).slice(0, 8).map(r => (
        <button key={`${r.kind}:${r.id}`} type="button" className="ai-ref" data-ref={`${r.kind}:${r.id}`} onClick={() => openAsWork(r.href)} title={`Open ${r.label} — Luna stays beside it`}>
          <span className="ai-ref-k">{r.kind === 'page' ? 'Page' : r.kind[0].toUpperCase() + r.kind.slice(1)}</span><span className="ai-ref-l">{r.label}</span><Icon name="chevron" size={12} />
        </button>
      ))}
    </span>
  );
}

/** A step's mark: done ticked, failed or dropped a warning, the rest a look. */
const stepIcon = (st: Used['status']): IconName => (st === 'done' ? 'check' : st === 'failed' || st === 'dropped' ? 'warning' : 'search');

interface Outs extends VisualOutputs { artifacts: HtmlArtifact[]; history: ReturnType<typeof earlierDecks> }
function ReplyTurn({ t, request, here, words, live, hands, onCard, onSuggest, onAgain, outs, onShow, onPresent, conversationId, actionContext, job, onDashboard, onTrack, activeGallery, hallThread, onMakerRate }: {
  /** The job in hand while this turn is being worked (docs/LUNA-AGENT.md) — its plan, ticking. */
  job?: ColleagueJob;
  /** Chat sheet inside Conversation mode — inline artifact cards. */
  hallThread?: boolean;
  request: string; actionContext?: {workspaceId?:string;projectId?:string}; conversationId?: string; t: ColleagueTurn; here: boolean; words: string; live: ReadonlyMap<string, unknown>; hands: boolean; onCard: (callId: string, yes: boolean) => void; onSuggest: (x: string) => void; onAgain: () => void; outs?: Outs; onShow?: (r: WorkRef) => void; onPresent?: (reportId: string) => void; onDashboard?: (document: boolean) => void; onTrack?: (yes: boolean) => void; activeGallery?: boolean; onMakerRate?: (turnId: string, yes: boolean) => void;
}) {
  // A closed reply menu must not subscribe to every action and project change.
  // Keep it mounted after first use so closing it cannot discard work in progress.
  const [actionsLoaded, setActionsLoaded] = useState(false);
  if (t.artifactId) {
    const artifact = outs?.artifacts.find(a => a.id === t.artifactId);
    return <li className="ai-turn is-colleague" data-turn={t.id} data-kind="reply">
      <LunaGlobe className="ai-avatar ai-orb" />
      <div className="ai-turn-b"><span className="ai-meta">Luna · {hhmm(t.at)}</span>
        {artifact ? <><p>{t.text}</p><button type="button" className="luna-file-receipt" onClick={() => onShow?.(artifactRef(artifact.id, artifact.title))}>
          <Icon name="document" size={20} /><span><strong>{artifact.title}</strong><small>{artifact.tracking === 'live' ? 'Artifacts · Live HTML' : 'Artifacts · HTML'}</small></span><Icon name="chevron" size={16} /></button>
          {t.trackingOffer && artifact.recipe && !artifact.tracking && <div className="luna-visual-actions"><button type="button" className="btn btn-sm" onClick={() => onTrack?.(true)}>Yes, track changes</button><button type="button" className="linkish" onClick={() => onTrack?.(false)}>Keep a snapshot</button></div>}</> : <p>This HTML file was removed from Artifacts.</p>}
      </div></li>;
  }
  if (t.trial) return (
    <li className="ai-turn is-colleague" data-turn={t.id} data-kind="reply" data-trial-review>
      <LunaGlobe className="ai-avatar ai-orb" />
      <div className="ai-turn-b"><span className="ai-meta">Luna · {hhmm(t.at)}</span>
        <p>{t.text}</p><TrialReadings trial={t.trial}/>
      </div>
    </li>
  );
  if (t.workbookReceipt) return (
    <li className="ai-turn is-colleague" data-turn={t.id} data-kind="reply" data-workbook-receipt {...((t.text ?? '').includes('Immediate loss report') ? { 'data-immediate-loss': '1' } : {})}>
      <LunaGlobe className="ai-avatar ai-orb" />
      <div className="ai-turn-b"><span className="ai-meta">Luna · {hhmm(t.at)}</span>
        <div data-ai-code="1">{(t.text ?? '').split('\n').filter(line => line.trim()).map((line, i) => <p key={i}>{line}</p>)}</div>
        {t.mappingAsk && !t.text?.includes(columnQuestion(t.mappingAsk)) && (
          <p data-mapping-ask>{columnQuestion(t.mappingAsk)}</p>
        )}
        {t.makerRateAsk && (
          <div className="card ai-card" data-maker-rate data-card-status={t.makerRateAsk.answer ?? 'waiting'}>
            <p className="ai-card-t">the maker's published rate, not the factory's actual rate</p>
            <p>{t.makerRateAsk.maker} {t.makerRateAsk.model}: {t.makerRateAsk.ratedSpeed} {t.makerRateAsk.unit}{t.makerRateAsk.packsPerMin !== t.makerRateAsk.ratedSpeed ? ` (${t.makerRateAsk.packsPerMin} packs a minute)` : ''}.</p>
            {t.makerRateAsk.conditions && <p>{t.makerRateAsk.conditions}</p>}
            <p><a href={t.makerRateAsk.sourceUrl} target="_blank" rel="noreferrer">{t.makerRateAsk.pageTitle}</a></p>
            {t.makerRateAsk.effect.split('\n').filter(Boolean).map(line => <p key={line}>{line}</p>)}
            {t.makerRateAsk.answer === 'yes' && <p className="ai-card-s is-done">Written as the line’s ideal rate. The report is run again.</p>}
            {t.makerRateAsk.answer === 'no' && <p className="sub">Nothing was written.</p>}
            {!t.makerRateAsk.answer && (
              <div className="ai-card-acts">
                <button type="button" className="btn btn-primary" data-maker-rate-yes onClick={() => onMakerRate?.(t.id, true)}>Yes</button>
                <button type="button" className="btn" data-maker-rate-no onClick={() => onMakerRate?.(t.id, false)}>Not now</button>
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
  if (t.documentLook) return (
    <li className="ai-turn is-colleague" data-turn={t.id} data-kind="reply" data-document-look>
      <LunaGlobe className="ai-avatar ai-orb" />
      <div className="ai-turn-b">
        <span className="ai-meta">Luna · {hhmm(t.at)}</span>
        <div data-ai-code="1">
          {(t.text ?? '').split(/\n\s*\n/).filter(Boolean).map((part, i) => {
            const facts = part.replace(/^Held:\n/, '').split('\n');
            return facts.every(line => line.startsWith('· '))
              ? <ul key={i}>{facts.map((line, n) => <li key={n}>{line.slice(2)}</li>)}</ul>
              : <p key={i}>{part}</p>;
          })}
        </div>
      </div>
    </li>
  );
  const used = t.used ?? [];
  const suggestions = visibleFollowUps(t.suggestions ?? [], used.length > 0);
  const threadArtifacts = hallThread && !t.answering ? artifactRefs(used.flatMap(u => u.refs)) : [];
  /* what this turn made — a chart as the version it made, a report as its newest (docs/CONVERSATIONAL-DATA.md) */
  const made = used.flatMap(u => u.refs).filter(r => r.kind === 'chart' || r.kind === 'convreport' || r.kind === 'result').filter((r, i, all) => all.findIndex(x => x.kind === r.kind && x.id === r.id) === i);
  // Visuals come from tool references. Plain messages need neither chart
  // reconstruction nor a chart panel while a later reply streams.
  const visual = outs && !t.answering && used.length ? visualsOf(t, request, outs) : undefined;
  const documentOnly = !!visual && !visual.charts.length && !visual.forms.length && visual.reports.length === 1 && textDocument(visual.reports[0]);
  const visualCount = visual ? visual.charts.length + visual.reports.length + visual.forms.length : 0;
  const steps = used.filter(u => u.kind !== 'write');
  const cards = used.filter(u => u.kind === 'write');
  return (
    <li className={'ai-turn is-colleague' + (t.struck ? ' is-struck' : '')} data-turn={t.id} data-kind="reply">
      <LunaGlobe className="ai-avatar ai-orb" state={t.answering === 'waiting' && here ? 'thinking' : undefined} />
      <div className="ai-turn-b">
        <span className="ai-meta">Luna · {hhmm(t.at)}</span>
        {t.answering === 'waiting' && here && (words ? <Words text={words} growing /> : <p className="sub ai-thinking" data-ai-working><span className="ai-dots" aria-hidden><i /><i /><i /></span>Luna is working on it…{steps.length > 0 && <span className="ai-working-now"> {steps[steps.length - 1].title}</span>}</p>)}
        {/* THE JOB, TICKING (21 November, docs/LUNA-AGENT.md): while she works a job her plan is under her words, each step saying where it
            stands; once she has answered it is kept folded under the answer, as her working is */}
        {t.answering === 'waiting' && here && job && <JobList job={job} live />}
        {t.answering === 'waiting' && !here && <p className="sub ai-line">{t.why ?? 'Not answered yet.'} <button type="button" className="linkish" onClick={onAgain}>Ask again</button></p>}
        {t.answering === 'failed' && <p className="sub ai-line is-off" data-ai-failed>{t.why ?? 'Luna could not answer.'} <button type="button" className="linkish" onClick={onAgain}>Ask again</button></p>}
        {t.photoReading && !t.answering ? <PhotoReadingCard text={t.text ?? ''} onUse={edited => onSuggest(edited)} onLeave={() => onSuggest('Not now')} /> : !t.answering && t.text ? <Words text={t.text} check={t.unsure} /> : null}
        {!activeGallery && !t.answering && outs && used.length > 0 && <ReplyCharts request={request} steps={used} results={outs.results} charts={outs.charts} onShow={onShow} />}
        {threadArtifacts.map(r => onShow && (
          <ConversationArtifactCard key={`${r.kind}:${r.id}`} ref={r} preview={used.find(u => u.refs.some(x => x.kind === r.kind && x.id === r.id))?.says} onOpen={() => onShow(r)} />
        ))}

        {visualCount > 0 && <div className="luna-visual-actions">
          {visualCount > 1 && !activeGallery && <button type="button" className="linkish" onClick={() => onShow?.(galleryRef(t.id))}>Open visuals together</button>}
          {(visual?.charts.length || visual?.reports.length) && !activeGallery ? <button type="button" className="linkish" onClick={() => onDashboard?.(documentOnly)}>{documentOnly ? 'Save HTML' : 'Make HTML dashboard'}</button> : null}
          {activeGallery && <span className="sub">Visuals open beside this conversation</span>}
        </div>}
        {/* HER WORKING, PUT AWAY (10 November — Rowland: "All I want to see basically is Luna working, and then what? … I see everything that she
            asks to look for … It's all a bit messy"): while she works, one line of what she is doing; once she has answered, her answer first
            and every step folded under one line, open to anyone who wants to check how she got there */}
        {t.job && !(t.answering === 'waiting' && here) && (
          <details className="ai-working" data-ai-job-kept>
            <summary>The job · {jobStands(t.job)}</summary>
            <JobList job={t.job} />
          </details>
        )}
        {steps.length > 0 && !(t.answering === 'waiting' && here) && (
          <details className="ai-working" data-ai-steps>
            <summary>How Luna worked it out · {steps.length} step{steps.length === 1 ? '' : 's'}</summary>
            <ul className="ai-steps" aria-label="What it looked at">
              {steps.map(u => (
                <li key={u.callId} className={'ai-step is-' + u.status} data-step={u.name}>
                  <Icon name={stepIcon(u.status)} size={14} />
                  <span className="ai-step-w"><b>{u.title}</b> — {u.says}</span>
                  <RefChips refs={u.refs} />
                </li>
              ))}
            </ul>
            {onShow && made.some(ref => ref.kind === 'chart') && made.filter(ref => ref.kind === 'result').map(ref => <button key={ref.id} type="button" className="linkish ai-beside" data-show-beside={'result:' + ref.id} onClick={() => onShow(ref)}>{ref.label || 'Open result'}</button>)}
          </details>
        )}
        {outs && made.map(r => {
          const [id, v] = r.id.split('@');
          /* beside the conversation, as the work (docs/LUNAR-ENVIRONMENT.md) — the chart, the result's table, the report as its document */
          const beside = onShow && <button key={`b-${r.kind}-${r.id}`} type="button" className="linkish ai-beside" data-show-beside={`${r.kind}:${r.id}`} onClick={() => onShow(r)}>Show beside the conversation ›</button>;
          if (r.kind === 'result' && made.some(ref => ref.kind === 'chart')) return null;
          if (r.kind === 'result') { const res = outs.results.get(id); return res ? <p key={r.id} className="sub ai-out-line" data-result-line={id}>Result {id} — {res.title}. {beside}</p> : null; }
          if (r.kind === 'chart') return null;
          const rep = outs.reports.find(x => x.id === id);
          const lastRef = [...made].reverse().find(x => x.kind === 'convreport' && x.id.startsWith(`${id}@`));
          const latestHere = (Number(v) || rep?.version) === rep?.version && lastRef?.id === r.id;
          const prior = !latestHere && outs.history.find(d => d.id === id && d.version === Number(v));
          if (rep && prior) return <details key={r.id} className="ai-guide-lesson" data-report-step={id}>
            <summary>View earlier slides · {prior.title} · version {prior.version}</summary>
            <ReportDocument historical report={prior} {...editionInputs(prior)} by={outs.by} />
          </details>;
          return rep ? <div key={r.id}><ReportCard report={rep} version={Number(v) || rep.version} latest={latestHere} {...reportInputs(rep, outs)} conversationId={conversationId} {...(outs.by ? { by: outs.by } : {})} {...(latestHere && onPresent ? { onPresent: () => onPresent(rep.id) } : {})} />{latestHere && beside}</div> : null;
        })}
        {!t.answering && (t.text || made.length > 0) && conversationId && <details className={used.length ? "ai-working" : "ai-message-options"} data-reply-faultline onToggle={e => { if (e.currentTarget.open) setActionsLoaded(true); }}><summary aria-label="Actions for this reply">{used.length ? "Action and evidence" : "⋯"}</summary>{actionsLoaded && <><CreateAction sources={[
          {kind:'conversation',id:conversationId,part:t.id,href:`/ai?c=${encodeURIComponent(conversationId)}`,label:'Luna conversation',how:'ai',excerpt:t.text?.slice(0,1200)},
          ...made.flatMap((r): ActionSource[] => r.id ? [{kind:r.kind === 'convreport' ? 'report' : r.kind === 'chart' ? 'chart' : 'result',id:r.id,href:r.href || `/ai?c=${encodeURIComponent(conversationId)}&work=${encodeURIComponent(`${r.kind}:${r.id}`)}`,label:r.label + (r.id.includes('@') ? ` · version ${r.id.split('@')[1]}` : ''),how:r.kind === 'convreport' ? 'ai' : 'record'}] : []),
        ]} context={{...actionContext, workspaceId:(outs && findingLine(made, outs)) || actionContext?.workspaceId}} /><ActionsFromSource source={{kind:'conversation',id:conversationId,part:t.id,href:`/ai?c=${encodeURIComponent(conversationId)}`,label:'Luna conversation',how:'ai'}} /></>}</details>}
        {/* RECEIPTS (W3): a write that went in without a card — said yes to before, or inside the agreed investigation — one line
            each, what landed and where; a card only for what was asked */}
        {cards.filter(u => u.auto && u.status === 'done').map(u => (
          <p key={u.callId} className="ai-receipt" data-receipt={u.name}><Icon name="check" size={13} /><span><b>{u.title}</b> — {u.says}</span><RefChips refs={u.refs} label="Where it landed" /></p>
        ))}
        {cards.filter(u => !(u.auto && u.status === 'done')).map(u => <WriteCard key={u.callId} u={u} live={live.has(u.callId)} hands={hands} onCard={onCard} />)}
        {/* EVERY FIGURE CHECKED (docs/LUNA-NEXT.md L1): the count looked for in Luna's working, and those found nowhere marked in the
            words above and named here */}
        {!t.answering && t.walkOrigin==='rechecked' && <p className="ai-figs sub">Comparison rechecked against the recorded readings.</p>}
        {!t.answering && t.walkOrigin==='assistant' && <p className="ai-figs sub">AI-assisted walk review</p>}
        {!t.answering && !t.walkOrigin && !t.walkAdvice && t.byCode && <p className="ai-figs sub" data-ai-code="1">Done in the app — no AI used.</p>}
        {!t.answering && t.checked !== undefined && !t.unsure?.length && figuresSaid({ checked: t.checked, unsure: [] }) && (
          <p className="ai-figs is-ok sub" data-ai-figures="ok"><Icon name="check" size={13} /> {figuresSaid({ checked: t.checked, unsure: [] })}</p>
        )}
        {!t.answering && !!t.unsure?.length && (
          <p className="ai-unsure" data-ai-unsure>
            {t.checked !== undefined && <span className="ai-figs-k" data-ai-figures="check">{figuresSaid({ checked: Math.max(t.checked, t.unsure.length), unsure: t.unsure })}</span>}
            {t.unsure.map(x => <span key={x} className="ai-check">Check this: {x}</span>)}
            {t.checked === undefined && <span className="sub"> — not in what Luna holds or what you said.</span>}
          </p>
        )}
        {!t.answering && suggestions.length > 0 && (
          <div className="ai-sugs" role="group" aria-label="Say next">
            {suggestions.slice(0, t.lossChoices?.length ? t.lossChoices.length : presentOffered(suggestions) ? PRESENT_CHIPS.length : 3).map(x => <button key={x} type="button" className="chip ai-sug" onClick={() => onSuggest(x)}>{x}</button>)}
          </div>
        )}
      </div>
    </li>
  );
}

/** A WRITE, ASKED — what it will do, the inputs that matter, Do it · Not now; then what happened. */
function WriteCard({ u, live, hands, onCard }: { u: Used; live: boolean; hands: boolean; onCard: (callId: string, yes: boolean) => void }) {
  const rows = cardRows(u.input);
  const batch = u.batch;
  const liveCard = live && (!batch || batch.callIds[0] === u.callId);
  if (u.status === 'refused') {
    return <p className="ai-step-refused sub" data-card-refused={u.name}><Icon name="warning" size={14} /> <b>{u.title}</b> — not offered: {u.says}</p>;
  }
  if (batch && batch.callIds[0] !== u.callId) return null;
  return (
    <div className={'ai-card is-' + u.status} data-card={u.name} data-card-status={u.status} {...(batch ? { 'data-job-batch': '1' } : {})}>
      <p className="ai-card-k">{u.status === 'waiting' ? 'Luna asks to' : u.status === 'done' ? 'Done' : u.status === 'declined' ? 'Not done' : 'Could not be done'}</p>
      <p className="ai-card-t">{u.title}</p>
      {batch && batch.items.length > 1 && (
        <ul className="ai-card-batch" data-job-batch-list>
          {batch.items.map(it => <li key={it.callId}><b>{it.title}</b> — {it.preview}</li>)}
        </ul>
      )}
      {u.preview && <p className="ai-card-p">{u.preview}</p>}
      {rows.length > 0 && <dl className="ai-card-rows">{rows.map(r => <div key={r.k}><dt>{r.k}</dt><dd>{r.v}</dd></div>)}</dl>}
      {u.said && <p className="ai-card-said" data-card-said>Said: {u.said}</p>}
      {u.status === 'waiting' && liveCard && (
        <div className="ai-card-acts">
          <button type="button" className="btn btn-primary" onClick={() => onCard(u.callId, true)}>{u.name === 'send_email' ? 'Send' : 'Do it'}</button>
          <button type="button" className="btn" onClick={() => onCard(u.callId, false)}>{u.name === 'send_email' ? 'Cancel' : 'Not now'}</button>
          {hands && <span className="sub ai-card-say">{SAY_TO_ANSWER}</span>}
        </div>
      )}
      {u.status === 'waiting' && !live && <p className="sub ai-card-s">This was waiting when the page closed — nothing was done. Ask again if it is still wanted.</p>}
      {u.status === 'done' && <p className="ai-card-s is-done"><Icon name="check" size={14} /><span className="ai-card-s-w">{u.says}</span><RefChips refs={u.refs} label="Open it" /></p>}
      {u.status === 'declined' && <p className="sub ai-card-s">You said not now — nothing was written.</p>}
      {u.status === 'failed' && <p className="ai-card-s is-off">{u.says}</p>}
    </div>
  );
}

/* ================================================================ the context */

type MakeFlow = {
  preview: (d: ColleagueDraft) => Promise<{ ok: true; title: string; says: string } | { ok: false; why: string }>;
  run: (d: ColleagueDraft) => Promise<{ ok: true; says: string } | { ok: false; why: string }>;
};

/* THE TASK (10 November, docs/AI-TASK.md — Rowland: "The user describes the work. Faultline works out how to support it."): the steps of
   the task kept on this subject, in the order the method takes them, each saying where it stands as the line's own records say it —
   done, done since the task began, old, not done — and the next one, which the person can start by saying so. Read live: a stop timed or
   a study made anywhere in the app moves it. */
const TASK_WORD: Record<TaskStep['status'], string> = { known: 'Done', old: 'Old', missing: 'Not done', counted:'Counts only' };
function TaskCard({ task, onSay }: { task: NonNullable<Thread['task']>; onSay: (words: string) => void }) {
  const [steps, setSteps] = useState<TaskStep[] | null>(null);
  useEffect(() => {
    if (!task.lineId) { setSteps([]); return; }
    let live = true;
    const read = () => { void evidenceFor(task.lineId as string, routeOfTask(task), Date.now(), task.startedAt).then(ev => { if (live) setSteps(ev?.steps ?? []); }); };
    read();
    const off = onDataChange(read);
    return () => { live = false; off(); };
  }, [task]);
  const next = steps ? nextStep(steps) : undefined;
  const done = steps?.filter(x => x.status === 'known').length ?? 0;
  return (
    <div className="ai-task" data-ctx-task>
      <p className="ai-ctx-k">The task{steps ? ` · ${done} of ${steps.length} known` : ''}</p>
      {!task.lineId ? <p className="sub ai-ctx-none">Which line it is on is still to say.</p> : !steps ? <p className="sub ai-ctx-none">Reading the line…</p> : (
        <ol className="ai-task-steps">
          {steps.map(st => (
            <li key={st.key} className={'ai-task-step is-' + st.status + (st === next ? ' is-next' : '')} data-task-step={st.key} data-task-status={st.status}>
              <span className="ai-task-word">{st === next ? 'Next' : TASK_WORD[st.status]}{st.sinceTask ? ' · this task' : ''}</span>
              <span className="ai-task-body"><a href={`#${st.href}`}>{st.label}</a>{st.finding ? <span className="sub"> — {st.finding}</span> : null}</span>
            </li>
          ))}
        </ol>
      )}
      {next && <button type="button" className="btn ai-task-go" data-task-go onClick={() => onSay(`Let’s do the next step — ${next.label}.`)}>Next: {next.label}</button>}
    </div>
  );
}

function ContextPanel({ onRegister, cur, parked, sources, nameOf, places = [], onBack, drafts, make, act, canMakeFactory, onSay, here, trail, room = [], agreed = [], onStop, onReadFile }: {
  /** A newer version of a SharePoint or OneDrive file, read as an upload is (X2). */
  onRegister: (file: File, client: string) => void;
  onReadFile?: (f: File, o: FileOrigin, customer?: string) => void;
  here?: WalkStop; trail?: readonly WalkStop[]; places?:readonly LocationWorkspace[];
  /** Who is in the room with the person, as Luna last said it. */
  room?: readonly string[];
  /** Investigations agreed in this conversation (W3): captured into without a card, each with Stop. */
  agreed?: { id: string; name: string }[]; onStop?: (projectId: string) => void;
  cur?: Thread; parked: Thread[]; sources: CapRef[]; nameOf: (k: 'line' | 'project' | 'problem' | 'story', id: string) => string | undefined; onBack: (t: Thread) => void;
  drafts: ColleagueDraft[]; make: MakeFlow; act: (draftId: string, items: FactoryOp[]) => Promise<CapResult>; canMakeFactory: boolean; onSay: (words: string) => void;
}) {
  const place = (s: ThreadScope, refs: readonly CapRef[]): CapRef[] => [
    ...(s.lineId ? [(()=>{const w=places.find(w=>w.id===s.lineId);return {kind:w&&isAreaPlace(w)?'page' as const:'line' as const,id:s.lineId,label:nameOf('line',s.lineId)??'The location',href:w?workLocation(w).href:`/lines/${encodeURIComponent(s.lineId)}`};})()] : []),
    ...(s.projectId ? [{ kind: 'project' as const, id: s.projectId, label: nameOf('project', s.projectId) ?? refs.find(r => r.kind === 'project' && r.id === s.projectId)?.label ?? 'The project', href: `/project/${encodeURIComponent(s.projectId)}` }] : []),
    ...(s.problemId ? [{ kind: 'problem' as const, id: s.problemId, label: refs.find(r => r.kind === 'problem' && r.id === s.problemId)?.label ?? 'The problem', href: refs.find(r => r.kind === 'problem' && r.id === s.problemId)?.href ?? `/snags?open=${encodeURIComponent(s.problemId)}` }] : []),
    ...(s.storyId ? [{ kind: 'story' as const, id: s.storyId, label: 'The Story', href: '/' }] : []),
    ...refs.filter(r => r.kind === 'study' && r.id === s.studyId).slice(0, 1),
  ];
  return (
    <div className="ai-ctx-in">
      {/* WHERE YOU ARE (10 November, docs/FACTORY-WALK.md) — the place, not the subject; the walk's stops under it */}
      {here && (
        <section className="ai-ctx-s" aria-label="Where you are" data-ctx-here>
          <p className="ai-ctx-h">Where you are</p>
          <p className="ai-ctx-t">{placeSaid(here) || 'A place not named'}</p>
          <p className="sub">Since {hhmm(here.at)}{(trail?.length ?? 0) > 1 ? ` · the walk: ${(trail ?? []).slice(-5).map(x => x.machine || x.line || x.area || '').filter(Boolean).join(' → ')}` : ''}</p>
        </section>
      )}
      {room.length > 0 && (
        <section className="ai-ctx-s" aria-label="In the room" data-ctx-room>
          <p className="ai-ctx-h">In the room</p>
          {room.map(r => <p key={r} className="ai-ctx-t">{r}</p>)}
          <p className="sub">As you introduced them — for this conversation only.</p>
        </section>
      )}
      {agreed.length > 0 && (
        <section className="ai-ctx-s ai-agreed" aria-label="Agreed" data-ctx-agreed>
          {agreed.map(a => (
            <p key={a.id} className="ai-agreed-l" data-agreed={a.id}>
              <span><b>Working within {a.name}</b><span className="sub"> — capturing into it as we go; anything consequential still asks.</span></span>
              <button type="button" className="btn btn-sm" data-agreed-stop onClick={() => onStop?.(a.id)}>Stop</button>
            </p>
          ))}
        </section>
      )}
      <section className="ai-ctx-s" aria-label="Now on" data-ctx-current>
        <p className="ai-ctx-h">Now on</p>
        {cur ? (
          <>
            <p className="ai-ctx-t">{cur.title}</p>
            {cur.objective && <p className="ai-ctx-aim" data-ctx-aim><span className="ai-ctx-k">Aim</span>{cur.objective}</p>}
            {cur.task && <TaskCard task={cur.task} onSay={onSay} />}
            {cur.job && <JobList job={cur.job} />}
            {cur.awaiting && (
              <div className="ai-await" data-ctx-await={cur.awaiting.tool}>
                <p className="ai-ctx-k">Over to you</p>
                <p className="ai-await-do">{cur.awaiting.handover}</p>
                <p className="ai-await-why">I can’t do this part on the screen. Tell me when it’s done and I’ll read what it says.</p>
                <div className="ai-await-acts">
                  <button type="button" className="b ghost" data-await-open onClick={() => nav(cur.awaiting?.href ?? '/')}>Open the page</button>
                  <button type="button" className="b" data-await-done onClick={() => onSay('Done — I’ve finished that on the page.')}>I’ve done it</button>
                </div>
              </div>
            )}
            {/* what kind of work it is (9 November): just talk, standalone or in the project — said, so nobody wonders where it will go */}
            <p className={'ai-mode-chip' + (cur.mode ? ` is-${cur.mode}` : '')} data-ctx-mode={cur.mode ?? 'open'}>{cur.mode ? MODE_WORD[cur.mode] : 'Not settled — project or standalone'}</p>
            <RefChips refs={place(cur.scope, cur.refs)} label="Where it is" />
            {cur.scope.machine && <p className="ai-ctx-aim" data-ctx-machine><span className="ai-ctx-k">Machine</span>{cur.scope.machine}</p>}
            {(cur.points ?? []).length > 0 && (
              <ul className="ai-points" data-ctx-points>
                {(cur.points ?? []).map(p => (
                  <li key={p.id} data-point={p.kind}><span className="ai-ctx-k">{p.kind === 'decision' ? 'Decided' : p.kind === 'assumption' ? 'Assumed' : p.answered ? 'Answered' : 'To answer'}</span><span>{p.text}{p.answered ? ` — ${p.answered}` : ''}</span></li>
                ))}
              </ul>
            )}
            {cur.notes.length > 0 ? (
              <ul className="ai-notes">
                {cur.notes.map(n => (
                  <li key={n.id}><span className={'ai-how' + (n.how === 'verified' ? ' is-verified' : '')} data-how={n.how}>{HOW_WORD[n.how]}</span><span>{n.text}</span></li>
                ))}
              </ul>
            ) : <p className="sub ai-ctx-none">Nothing noted yet — what is seen, said or measured is kept here, each saying how it is known.</p>}
          </>
        ) : <p className="sub ai-ctx-none">Nothing yet — say what you are looking at, and it becomes the subject here.</p>}
      </section>
      <NotebookBox lineId={cur?.scope.lineId} />
      {drafts.length > 0 && (
        <section className="ai-ctx-s" aria-label="Being built" data-ctx-built>
          <p className="ai-ctx-h">Being built · {drafts.length}</p>
          {[...drafts].sort((a, b) => b.at - a.at).map(d => (d.kind === 'factory'
            ? <FactoryDraftBox key={d.id} d={d} onRegister={onRegister} make={make} act={items => act(d.id, items)} canMake={canMakeFactory} />
            : <DraftBox key={d.id} d={d} make={make} onSay={onSay} />))}
        </section>
      )}
      {/* what is parked and every record read or changed — one line each, one tap away (F2, docs/DESIGN.md) */}
      <div className="ai-ctx-s" data-ctx-parked>
        <Fold id="luna-parked" start={false} title="Parked" says={parked.length ? `${parked.length} waiting — ${parked.slice(0, 2).map(t => t.title).join(', ')}${parked.length > 2 ? '…' : ''}` : 'Nothing parked'}>
          {parked.length ? (
            <ul className="ai-parked">
              {parked.map(t => (
                <li key={t.id} data-parked={t.title}>
                  <span><b>{t.title}</b>{t.notes.length ? <span className="sub"> · {t.notes.length} note{t.notes.length === 1 ? '' : 's'}</span> : null}</span>
                  <button type="button" className="btn btn-sm" onClick={() => onBack(t)}>Back to this</button>
                </li>
              ))}
            </ul>
          ) : <p className="sub ai-ctx-none">Change the subject and the last one waits here.</p>}
        </Fold>
      </div>
      {/* THE FILES LUNA CAN READ (20 November, docs/CONNECTED-LUNA.md X2): where each came from, a newer version checked */}
      <LunaFiles onRead={onReadFile} />
      <div className="ai-ctx-s" data-ctx-sources>
        <Fold id="luna-sources" start={false} title="Sources" says={sources.length ? `${sources.length} record${sources.length === 1 ? '' : 's'} read or changed` : 'None read yet'}>
          {sources.length ? <RefChips refs={sources} label="Every record read or changed" /> : <p className="sub ai-ctx-none">Every record Luna reads or changes in this conversation is listed here.</p>}
        </Fold>
      </div>
    </div>
  );
}

/* ================================================================ what their words mean */

/** WHAT LUNA KNOWS ABOUT THEIR WORDS (docs/LUNA-NEXT.md L3): the notebook of the subject's client and the person's own, each entry with
 *  Take off (struck, kept — the person's own hand, no card needed). Shown only when it holds something. */
function NotebookBox({ lineId }: { lineId?: string }) {
  const [nb, setNb] = useState<{ client: string; own?: Notebook; cl?: Notebook }>({ client: '' });
  useEffect(() => {
    let live = true, request = 0;
    const load = async () => {
      const current = ++request;
      const [line, studies] = await Promise.all([lineId ? getWorkspace(lineId) : undefined, displayStudies()]);
      const client = line?.clientName?.trim() ?? '';
      const r = await readNotebooks(client, studies);
      if (live && current === request) setNb({ client, ...(r.own ? { own: r.own } : {}), ...(r.client ? { cl: r.client } : {}) });
    };
    void load();
    const off = onDataChange(() => void load());
    return () => { live = false; off(); };
  }, [lineId]);
  const rows = [...liveEntries(nb.cl).map(e => ({ e, nb: nb.cl as Notebook })), ...liveEntries(nb.own).map(e => ({ e, nb: nb.own as Notebook }))];
  if (!rows.length) return null;
  return (
    <div className="ai-ctx-s" data-ctx-notebook>
      <Fold id="luna-words" start={false} title={nb.cl ? `What words mean for ${nb.client}` : 'What your words mean'} says={`${rows.length} word${rows.length === 1 ? '' : 's'} Luna knows — ${rows.slice(0, 2).map(r => r.e.term).join(', ')}${rows.length > 2 ? '…' : ''}`}>
      <ul className="ai-points">
        {rows.map(({ e, nb: n }) => (
          <li key={e.id} data-meaning={e.term}>
            <span className="ai-ctx-k">{e.term}</span><span>{e.means}{n === nb.own && nb.cl ? <span className="sub"> · yours, everywhere</span> : null}</span>
            <button type="button" className="linkish" data-meaning-off onClick={() => void strikeMeaning(n.id, e.id, Date.now())}>Take off</button>
          </li>
        ))}
      </ul>
      </Fold>
    </div>
  );
}

/* ================================================================ being built */

const OWNER_CAN = canAt('owner');

/** A TOOL BEING FILLED FROM THE CONVERSATION — its fields as understood, each with how it is known (a correction shows what it
 *  replaced, struck), what is still missing as chips that start the sentence in the box, a custom sheet's metrics as Faultline
 *  works them, and Make it (the write card flow) — or Open it once it is a record. A client is offered no Make it. */
function DraftBox({ d, make, onSay }: { d: ColleagueDraft; make: MakeFlow; onSay: (words: string) => void }) {
  const jobCan = useAccess(d.scope.projectId ?? '');
  const can = d.scope.projectId ? jobCan : OWNER_CAN;
  const got = captured(d), need = missing(d), ms = metricsOf(d);
  const [ask, setAsk] = useState<{ says: string } | { why: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const start = async () => { setSaid(null); const p = await make.preview(d); setAsk(p.ok ? { says: p.says } : { why: p.why }); };
  const doIt = async () => {
    setBusy(true);
    try { const r = await make.run(d); setSaid(r.ok ? { text: r.says, bad: false } : { text: r.why, bad: true }); setAsk(null); } finally { setBusy(false); }
  };
  const open = async () => { if (!d.studyId) return; const s = await getStudy(d.studyId); if (s && !s.deletedAt) nav(studyHref(s)); else setSaid({ text: 'That record is not on this device any more.', bad: true }); };
  return (
    <div className="ai-draft" data-draft={d.id} data-draft-kind={d.kind} data-draft-status={d.status}>
      <p className="ai-draft-t"><b>{d.title}</b><span className="sub">{toolTitle(d.kind, d.key, d.structure)} · {d.status === 'made' ? 'a record' : 'a draft — nothing kept as a record yet'}</span></p>
      {got.length > 0 ? (
        <ul className="ai-draft-f" aria-label="What it has understood">
          {got.map(c => (
            <li key={c.field.name} data-field={c.field.name}>
              <span className="ai-draft-k">{c.field.label}{c.field.added ? ' · added to this one' : ''}</span>
              <span className="ai-draft-v">{(c.entry.earlier ?? []).slice(-1).map((e, i) => <s key={i} data-earlier>{valueWords(c.field, e.value)}</s>)}{c.words}</span>
              <span className="ai-how" data-how={c.entry.how}>{HOW_WORD[c.entry.how]}</span>
            </li>
          ))}
        </ul>
      ) : <p className="sub ai-ctx-none">Nothing filled in yet — say it and it goes in here, with how it is known.</p>}
      {ms.length > 0 && (
        <ul className="ai-draft-m" aria-label="Worked out by Luna" data-draft-metrics>
          {ms.map(m => <li key={m.metric.id} data-metric={m.metric.name}><span className="ai-draft-k">{m.metric.name} — worked out by Luna</span><span className="ai-draft-v">{m.value !== undefined ? m.said : `waits on ${m.missing.join(', ')}`}</span></li>)}
        </ul>
      )}
      {need.length > 0 ? (
        <>
          <p className="ai-ctx-h">Still missing</p>
          <div className="ai-draft-miss" role="group" aria-label="Still missing">
            {need.map(f => <button key={f.name} type="button" className="chip" data-missing={f.name} onClick={() => onSay(`${f.label}: `)}>{f.label}</button>)}
          </div>
        </>
      ) : d.status === 'draft' && <p className="sub ai-ctx-none">Everything it needs is there.</p>}
      {ask && 'says' in ask && (
        <div className="ai-card is-waiting" data-draft-card>
          <p className="ai-card-k">Luna asks to</p>
          <p className="ai-card-p">{ask.says}</p>
          <div className="ai-card-acts">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void doIt()}>Do it</button>
            <button type="button" className="btn" onClick={() => setAsk(null)}>Not now</button>
          </div>
        </div>
      )}
      {ask && 'why' in ask && <p className="sub ai-draft-ask is-off" role="status">{ask.why}</p>}
      {said && <p className={'ai-draft-ask' + (said.bad ? ' is-off' : '')} role="status">{said.text}</p>}
      <div className="ai-draft-acts">
        {can.edit && !ask && need.length === 0 && <button type="button" className={'btn' + (d.status === 'draft' ? ' btn-primary' : '')} data-make onClick={() => void start()}>{d.status === 'made' ? 'Update the record' : 'Make it'}</button>}
        {d.status === 'made' && d.studyId && <button type="button" className="btn" data-open-made onClick={() => void open()}>Open it ›</button>}
      </div>
      {!can.edit && <p className="sub ai-ctx-none" data-draft-readonly>You can read this here; the people doing the work on the project make it a record.</p>}
    </div>
  );
}

/* ================================================================ the work and the measurement */

/** THE WORK PANE (lib/pane; docs/AI-OPERATING.md) — the real page of what the conversation is working on: the tool's own page, its
 *  capture screen, its report made on arrival. The same app on the same data, redrawn as each write lands. At a desk beside the
 *  conversation; on a phone over it, with the way back to the conversation at its top. */
/** What the conversation made, drawn beside it — a chart, a result's table, a report as its document — from the conversation's own
 *  kept outputs (colleague/AiOutputs). A page is the app's own page in its frame. */
function workOutput(work: WorkRef, outs?: Outs, onPresent?: (reportId: string) => void, conversationId?: string): JSX.Element | null {
  if (!outs || (work.kind !== 'chart' && work.kind !== 'convreport' && work.kind !== 'result')) return null;
  const [id, v] = work.id.split('@');
  if (work.kind === 'result') { const r = outs.results.get(id); return r ? <ResultTable result={r} /> : <p className="sub">That result is not in this conversation any more.</p>; }
  if (work.kind === 'chart') { const c = outs.charts.get(id); return c ? <ChartCard chart={c} version={Number(v) || c.versions.length} results={outs.results} animated /> : <p className="sub">That chart is not in this conversation any more.</p>; }
  const rep = outs.reports.find(x => x.id === id);
  const prior = rep && Number(v) !== rep.version && outs.history.find(d => d.id === id && d.version === Number(v));
  if (prior) return <ReportDocument historical report={prior} {...editionInputs(prior)} by={outs.by} />;
  return rep ? <>{v && Number(v) !== rep.version && <p className="sub">This source was linked at version {v}. The report below is the current version, {rep.version}.</p>}<ReportDocument report={rep} {...reportInputs(rep, outs)} conversationId={conversationId} {...(outs.by ? { by: outs.by } : {})} {...(onPresent ? { onPresent: () => onPresent(rep.id) } : {})} /></> : <p className="sub">That report is not in this conversation any more.</p>;
}

function WorkPane({ work, outs, conversationId, open, onClose, onGone, onPresent, extra, label, conversationPane, onReturnToDashboards }: { onReturnToDashboards?:()=>void; work: WorkRef; extra?: JSX.Element; label?: string; outs?: Outs; conversationId?: string; open: boolean; onClose: () => void; onGone: () => void; onPresent?: (reportId: string) => void; conversationPane?: boolean }) {
  const made = extra ?? workOutput(work, outs, onPresent, conversationId);
  return (
    <aside className={'ai-work' + (open ? ' is-open' : '')} aria-label={`The work — ${work.label}`} data-work data-work-href={work.href} data-work-kind={work.kind} {...(work.kind === 'artifact' || conversationPane ? { 'data-conversation-artifact-pane': '' } : {})}>
      <header className="ai-work-h">
        <button type="button" className="btn ai-work-back" onClick={onClose} aria-label="Back to the conversation"><Icon name="chevronLeft" size="1.05em" />Conversation</button>
        <b className="ai-work-t">{label ?? work.label}</b>
        {!made && <button type="button" className="btn ai-work-full" onClick={() => nav(work.href.replace(/([?&])save=1(&|$)/, (_m, a: string, b: string) => (b ? a : '')).replace(/[?&]$/, ''))}>Open the page</button>}
        {onReturnToDashboards ? <button type="button" className="btn" onClick={onReturnToDashboards} aria-label="Back to Dashboards"><Icon name="board" size="1em"/>Dashboards</button> : <button type="button" className="btn ai-work-x" onClick={onGone} aria-label="Close the work"><Icon name="close" size="1.05em" /></button>}
      </header>
      {made ? <div className="ai-work-made" data-work-made>{made}</div>
        : <iframe key={work.href} className="ai-work-f" name={WORK_PANE} title={work.label} src={paneSrc(work.href)} data-work-frame />}
    </aside>
  );
}

const hmOf = (t: number): string => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
type MeasureLike = { label: string; startedAt: number; events: { id: string; at: number; says: string; struck?: boolean }[] };
/** The measurement running — what it is, how many are captured, the last one; Undo, Review and End are one press each. */
function MeasureStrip({ m, onUndo, onReview, onEnd, onShow }: { m: MeasureLike; onUndo: () => void; onReview: () => void; onEnd: () => void; onShow: () => void }) {
  const live = m.events.filter(e => !e.struck);
  const last = [...live].sort((a, b) => b.at - a.at)[0];
  return (
    <div className="ai-measure" role="status" data-measure>
      <span className="ai-measure-dot" aria-hidden />
      <span className="ai-measure-l"><b>{m.label}</b><span className="sub"> since {hmOf(m.startedAt)} · {live.length} captured{last ? ` · last: ${last.says}` : ' · say each event as it happens'}</span></span>
      <span className="ai-measure-acts">
        <button type="button" className="btn btn-sm" onClick={onShow}>Show</button>
        <button type="button" className="btn btn-sm" disabled={!live.length} onClick={onUndo} data-measure-undo>Undo</button>
        <button type="button" className="btn btn-sm" onClick={onReview} data-measure-review>Review</button>
        <button type="button" className="btn btn-sm" onClick={onEnd} data-measure-end>End</button>
      </span>
    </div>
  );
}
/** Every event captured, in order, each with its time — one taken back said so; any one can be taken back. */
function MeasureReview({ m, onUndo }: { m: MeasureLike; onUndo: (id: string) => void }) {
  if (!m.events.length) return <p className="sub">Nothing captured yet.</p>;
  return (
    <ol className="ai-measure-list" data-measure-list>
      {[...m.events].sort((a, b) => a.at - b.at).map(e => (
        <li key={e.id} className={e.struck ? 'is-struck' : ''} data-measure-event={e.id}>
          <span className="ai-measure-at">{hmOf(e.at)}</span>
          <span className="ai-measure-s">{e.says}{e.struck ? ' — taken back' : ''}</span>
          {!e.struck && <button type="button" className="btn btn-sm" onClick={() => onUndo(e.id)}>Take back</button>}
        </li>
      ))}
    </ol>
  );
}
