import type { Types } from 'mongoose';
import type { TableSessionContext } from './modules/public/table-session';
import type { UserDoc } from './models/user';

declare global {
  namespace Express {
    interface Request {
      auth?: { user: UserDoc; sessionId: string };
      /** Set by requireTenant. Handlers take the venue from here, never from the body. */
      venueId?: Types.ObjectId;
      /** Set by requireTableSession for customers. */
      tableSession?: TableSessionContext;
    }
  }
}
