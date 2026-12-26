import { Injectable } from "moost";
import { encodeSession } from "./session-codec";
import { sessionSecret } from "./session-secret";
import type { SessionPayload } from "./session-payload";

@Injectable("SINGLETON")
export class SessionService {
  readonly secret = sessionSecret();

  encode(payload: SessionPayload) {
    return encodeSession(payload, this.secret);
  }
}
