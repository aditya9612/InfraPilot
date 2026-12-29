import { configureStore } from "@reduxjs/toolkit";
import projectReducer from "./features/projects/project.slice";

export const store = configureStore({
    reducer: {
        // Register feature reducers here
        projects: projectReducer,
    },
});

// Root state type
export type RootState = ReturnType<typeof store.getState>;

// Dispatch type
export type AppDispatch = typeof store.dispatch;