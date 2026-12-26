/** HTML xabarga qo'yiladigan ism va guruh nomi uchun */
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const fromOf = (f: { id: number; username?: string; first_name: string; last_name?: string }) => ({
  id: f.id,
  username: f.username,
  first_name: f.first_name,
  last_name: f.last_name,
});
