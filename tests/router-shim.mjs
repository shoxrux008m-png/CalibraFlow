import { createRequire } from 'node:module';
const router = createRequire(import.meta.url)('react-router-dom');
export const { Link, NavLink, Route, Routes, MemoryRouter, BrowserRouter, useLocation, useNavigate, useParams, useSearchParams } = router;
