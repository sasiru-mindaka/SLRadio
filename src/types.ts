/** A single radio channel. */
export interface Station {
  name: string;
  lang: 'si' | 'ta' | 'en';
  logo: string;
  img: string;
  stream: string;
}

export type MessageType = 'loading' | 'error' | 'offline' | 'online';

export type LangFilter = 'all' | 'si' | 'ta' | 'en';
