"use strict";
const c=require("./config"),db=require("./storage");
function isOwner(id){return String(id)===String(c.ownerId);}
function canManage(member,guildId){if(!member)return false;const managers=db.guild(guildId).managers||[];return isOwner(member.id)||member.permissions?.has?.("Administrator")||managers.includes(member.id)||member.roles?.cache?.some(r=>managers.includes(r.id));}
module.exports={isOwner,canManage};
