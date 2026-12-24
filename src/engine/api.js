export const store = {
  get(key) {
    try {
      return localStorage.getItem("tree." + key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem("tree." + key, String(value));
    } catch {
      /* private browsing or quota exceeded */
    }
  },
};
