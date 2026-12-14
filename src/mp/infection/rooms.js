// INFECTION rooms: public quick match w-inf*, local test rooms test-inf* / w-test-inf*
export const isInfRoom = room => /^(w-inf|test-inf|w-test-inf)/i.test(String(room || ''));
