import type { RoomModule } from '../packages/room-runtime/types';
const ALL_ROOMS: RoomModule[] = [
  {id:'living-room', label:'Living room · Nov 25', build:async () => (await import('./living-room')).livingRoom.build()},
  {id:'living-room-hallway', label:'Living room + hallway', build:async () => (await import('./home')).home.build()},
  {id:'hallway', label:'Hallway · Nov 29', build:async () => (await import('./hallway')).hallway.build()},
  {id:'living-room-plan', label:'Living room · TV wall plan', build:async () => (await import('./living-room-plan')).livingRoomPlan.build()},
  {id:'living-room-plan-dark', label:'Living room · TV wall plan · dark oak', build:async () => (await import('./living-room-plan')).livingRoomPlanDark.build()},
];
/**
 * Build-time room filter: VITE_ROOMS is a comma-separated list of room ids to show (the Pages
 * build publishes only the dark-oak TV-wall plan). Unset shows every room; nothing is deleted.
 */
const only = (import.meta.env.VITE_ROOMS ?? '').split(',').map((id: string) => id.trim()).filter(Boolean);
export const ROOMS: RoomModule[] = only.length ? ALL_ROOMS.filter((r) => only.includes(r.id)) : ALL_ROOMS;
export const roomById = (id:string|null) => ROOMS.find(r=>r.id===id) ?? ROOMS[0];
export type {BuiltRoom, RoomModule} from '../packages/room-runtime/types';
