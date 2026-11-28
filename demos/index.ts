import type { RoomModule } from '../packages/room-runtime/types';
export const ROOMS: RoomModule[] = [
  {id:'living-room', label:'Living room · Nov 25', build:async () => (await import('./living-room')).livingRoom.build()},
  {id:'living-room-plan', label:'Living room · TV wall plan', build:async () => (await import('./living-room-plan')).livingRoomPlan.build()},
];
export const roomById = (id:string|null) => ROOMS.find(r=>r.id===id) ?? ROOMS[0];
export type {BuiltRoom, RoomModule} from '../packages/room-runtime/types';
