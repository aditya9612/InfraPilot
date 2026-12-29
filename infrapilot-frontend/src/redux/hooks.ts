
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "./store";

// ==========================================
// Typed Redux Hooks
// ==========================================

// useAppDispatch
// Provides the correctly typed Redux dispatch function.
// It supports dispatching normal Redux actions and async
// actions created using createAsyncThunk.
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();

// useAppSelector
// Provides the correctly typed Redux selector function.
// It gives access to the complete Redux store state with
// TypeScript type safety and autocomplete.
export const useAppSelector = useSelector.withTypes<RootState>();
