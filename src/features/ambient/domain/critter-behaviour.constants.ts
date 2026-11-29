import type { Kind, Pose } from '@/features/ambient/domain/critters.utils';

export type Behaviour = {
  walk: number; // m/s at speed 1
  turn: number; // rad/s
  stride: number; // metres per leg cycle
  swing: number; // leg swing amplitude (rad)
  bob: number; // body bob (m)
  gait: 'trot' | 'hop' | 'strut';
  rest: Pose[]; // what it does when it settles
  sleeps: boolean;
  forage: 'sniff' | 'graze' | 'peck'; // head-down behaviour between walks
  forageP: number; // chance that a pause is spent with the head down (a hen pecks most of the time, a dog now and then)
  wag: number; // tail activity 0..1
  roam: number; // radius (m) the "Let it wander" chip starts with
  flock?: true;
  likes: RegExp; // furniture it likes to be near (kinds)
  shelter: RegExp; // where it goes to sleep
  pause: [number, number]; // idle seconds between walks
};

export const BEHAVIOUR: Record<Kind, Behaviour> = {
  dog: {
    walk: 0.9,
    turn: 4,
    stride: 0.55,
    swing: 0.6,
    bob: 0.012,
    gait: 'trot',
    rest: ['sit', 'lie'],
    sleeps: true,
    forage: 'sniff',
    forageP: 0.2,
    wag: 0.8,
    roam: 1.5,
    likes: /^an_(kennel|dog_house|dog_bed|bowls|dog_run|kennel_run)/,
    shelter: /^an_(kennel|dog_house|dog_bed)/,
    pause: [2, 6],
  },
  small: {
    walk: 0.35,
    turn: 6,
    stride: 0.2,
    swing: 0.7,
    bob: 0.004,
    gait: 'trot',
    rest: ['lie', 'sit'],
    sleeps: true,
    forage: 'sniff',
    forageP: 0.3,
    wag: 0,
    roam: 0.8,
    likes: /^an_(bowls|feeder|hay|cat_house)/,
    shelter: /^an_(cat_house|hutch)/,
    pause: [2, 7],
  },
  cat: {
    walk: 0.55,
    turn: 5,
    stride: 0.4,
    swing: 0.55,
    bob: 0.008,
    gait: 'trot',
    rest: ['lie', 'sit'],
    sleeps: true,
    forage: 'sniff',
    forageP: 0.15,
    wag: 0.3,
    roam: 1.5,
    likes: /^an_(cat_|bowls|scratch|dog_bed)/,
    shelter: /^an_(cat_house|cat_tree|dog_bed)/,
    pause: [3, 8],
  },
  hop: {
    walk: 0.7,
    turn: 6,
    stride: 0.38,
    swing: 0.7,
    bob: 0.07,
    gait: 'hop',
    rest: ['lie', 'sit'],
    sleeps: true,
    forage: 'sniff',
    forageP: 0.3,
    wag: 0,
    roam: 1,
    likes: /^an_(hutch|rabbit_|bowls|feeder|hay)/,
    shelter: /^an_(hutch|rabbit_)/,
    pause: [2, 6],
  },
  fowl: {
    walk: 0.5,
    turn: 7,
    stride: 0.22,
    swing: 0.8,
    bob: 0.01,
    gait: 'strut',
    rest: ['sit'],
    sleeps: true,
    forage: 'peck',
    forageP: 0.6,
    wag: 0.2,
    roam: 1.5,
    flock: true,
    likes: /^an_(coop|chicken_|feeder|duck_|bird_|trough|pond)/,
    shelter: /^an_(coop|chicken_|duck_house)/,
    pause: [1, 4],
  },
  hoof: {
    walk: 0.55,
    turn: 2.2,
    stride: 0.9,
    swing: 0.4,
    bob: 0.01,
    gait: 'trot',
    rest: ['lie'],
    sleeps: true,
    forage: 'graze',
    forageP: 0.5,
    wag: 0.4,
    roam: 3,
    flock: true,
    likes: /^an_(barn|stable|trough|hay|feeder)/,
    shelter: /^an_(barn|stable)/,
    pause: [4, 10],
  },
  slow: {
    walk: 0.1,
    turn: 1.2,
    stride: 0.12,
    swing: 0.5,
    bob: 0,
    gait: 'trot',
    rest: ['lie'],
    sleeps: true,
    forage: 'sniff',
    forageP: 0.2,
    wag: 0,
    roam: 1,
    likes: /^an_(bowls|feeder)/,
    shelter: /^an_(hutch)/,
    pause: [5, 12],
  },
};
