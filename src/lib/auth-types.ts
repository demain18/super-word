/** 클라이언트로 내려보내는 로그인 유저 정보. */
export interface AppUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
}
