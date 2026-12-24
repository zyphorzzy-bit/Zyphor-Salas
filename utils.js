"use strict";
const { PermissionFlagsBits } = require("discord.js");
const config = require("./config");
function isOwner(userId) { return Boolean(config.ownerId) && String(userId) === String(config.ownerId); }
function isAdmin(member) { return Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator)); }
function canManageGuild(member, data) { return Boolean(member) && (isOwner(member.id) || isAdmin(member) || (data?.managers || []).includes(member.id)); }
function canManageConfig(guild, member, data) { return canManageGuild(member, data); }
function safeText(value, max = 1000) { return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, max); }
function errorMessage(error) {
  const status = error?.status;
  if (status === 401) return "Token da Nix API ausente ou inválido.";
  if (status === 403) return "O token da Nix API não tem permissão.";
  if (status === 429) return "Limite da API atingido. Tente novamente em instantes.";
  if (status === 503) return "A API está temporariamente indisponível.";
  return safeText(error?.message || "Erro desconhecido.", 300);
}
module.exports = { isOwner, isAdmin, canManageGuild, canManageConfig, safeText, errorMessage };