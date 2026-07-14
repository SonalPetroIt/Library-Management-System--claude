import { Request, Response } from 'express';
import * as authService from './auth.service';
import { env } from '../../config/env';

const REFRESH_COOKIE = 'refreshToken';
const cookieOpts = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'lax' as const,
  path: env.apiPrefix + '/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;
  const result = await authService.login(email, password);
  res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOpts);
  res.json({ user: result.user, accessToken: result.accessToken });
}

export async function register(req: Request, res: Response) {
  const result = await authService.register(req.body);
  res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOpts);
  res.status(201).json({ user: result.user, accessToken: result.accessToken });
}

export async function refresh(req: Request, res: Response) {
  const token = req.cookies?.[REFRESH_COOKIE] ?? req.body?.refreshToken;
  const result = await authService.refresh(token);
  res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOpts);
  res.json({ user: result.user, accessToken: result.accessToken });
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, { path: cookieOpts.path });
  res.json({ message: 'Logged out' });
}

export async function me(req: Request, res: Response) {
  const user = await authService.getMe(req.user!.id);
  res.json(user);
}

export async function changePassword(req: Request, res: Response) {
  await authService.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword);
  res.json({ message: 'Password changed. Please log in again.' });
}
