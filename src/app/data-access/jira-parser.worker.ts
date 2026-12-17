/// <reference lib="webworker" />
// Parses big Jira exports off the main thread. All logic lives in jira-parser.protocol.ts (tested there);
// this file only wires it to the worker's message events. Started by JiraParser.
import { handleParserRequest, ParserRequest } from './jira-parser.protocol';

addEventListener('message', ({ data }: MessageEvent<ParserRequest>) => {
  postMessage(handleParserRequest(data));
});
