import { ACCESS_COOKIE, verifyAccessToken } from '../security/jwt.js';

export const requireAuth = (req, res, next) => {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) {
    return res.status(401).json({
      error: 'Sessão expirada ou não autenticada.',
      code: 'AUTH_REQUIRED',
    });
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      username: payload.username,
      nome: payload.nome,
      mustChangePassword: Boolean(payload.mustChangePassword),
    };
    return next();
  } catch {
    return res.status(401).json({
      error: 'Token de acesso inválido ou expirado.',
      code: 'AUTH_REQUIRED',
    });
  }
};

export const requirePasswordChanged = (req, res, next) => {
  if (req.user?.mustChangePassword) {
    return res.status(403).json({
      error: 'É obrigatório alterar a senha inicial antes de acessar o sistema.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
  }
  return next();
};
