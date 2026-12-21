import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type AppRole = 'user' | 'admin';

type SessionState = {
  activeRole: AppRole | null;
};

const initialState: SessionState = {
  activeRole: null,
};

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    setActiveRole(state, action: PayloadAction<AppRole>) {
      state.activeRole = action.payload;
    },
    clearActiveRole(state) {
      state.activeRole = null;
    },
  },
});

export const { setActiveRole, clearActiveRole } = sessionSlice.actions;
export default sessionSlice.reducer;
