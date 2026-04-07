import { configureStore } from '@reduxjs/toolkit';
import dataReducer from './dataSlice';
import reportReducer from './reportSlice';
import uiReducer from './uiSlice';

const store = configureStore({
  reducer: {
    data: dataReducer,
    reports: reportReducer,
    ui: uiReducer,
  },
});

export default store;
