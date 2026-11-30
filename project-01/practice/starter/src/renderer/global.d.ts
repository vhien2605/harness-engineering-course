import type { KnowledgeApi } from '../shared/types';

declare global {
  interface Window {
    api: KnowledgeApi;
  }
}

export {};
