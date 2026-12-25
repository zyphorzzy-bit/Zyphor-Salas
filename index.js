"use strict";
const {Client,GatewayIntentBits,Partials,REST,Routes,MessageFlags}=require("discord.js");
const commands=require("./commands");
const interactions=require("./interactions");
const systems=require("./systems");
const storage=require("./storage");
const ticketSystem=require("./ticket-system");
const TOKEN=process.env.DISCORD_TOKEN,CLIENT_ID=process.env.DISCORD_CLIENT_ID;
if(!TOKEN)throw new Error("A variável DISCORD_TOKEN não está configurada.");
if(!CLIENT_ID)throw new Error("A variável DISCORD_CLIENT_ID não está configurada.");
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent,GatewayIntentBits.GuildModeration],partials:[Partials.Channel,Partials.Message,Partials.GuildMember]});
async function registerCommands(){
 const rest=new REST({version:"10"}).setToken(TOKEN);
 for (const guild of client.guilds.cache.values()) {
  try { await rest.put(Routes.applicationGuildCommands(CLIENT_ID, guild.id), { body: [] }); }
  catch (error) { console.error("[ZYPhor Salas] Não foi possível limpar comandos antigos do servidor " + guild.id + ":", error); }
 }
 await rest.put(Routes.applicationCommands(CLIENT_ID),{body:commands.allData.map(c=>c.toJSON())});
 console.log("[ZYPhor Salas] Comandos globais /config e /criar registrados; comandos antigos dos servidores removidos.");
}
client.once("ready",async()=>{
 console.log("[ZYPhor Salas] Online como "+client.user.tag+" em "+client.guilds.cache.size+" servidor(es).");
 storage.ensureDirectories();
 try{await registerCommands();}catch(e){console.error("[ZYPhor Salas] Falha ao registrar comandos:",e);}
 try{await systems.initializeSystems(client);}catch(e){console.error("[ZYPhor Salas] Falha ao inicializar sistemas:",e);}
});
client.on("messageCreate",async m=>{try{await commands.executePrefix(m);}catch(e){console.error("[ZYPhor Salas] Erro em messageCreate:",e);}});
client.on("interactionCreate",async i=>{
 try{
  if(i.isChatInputCommand()){await commands.execute(i);return;}
  if(await commands.handleComponent(i))return;
  if(await ticketSystem.handle(i))return;
  await interactions.handleInteraction(i);
 }catch(e){
  console.error("[ZYPhor Salas] Erro na interação:",e);
  const payload={content:"Ocorreu um erro ao executar essa interação.",flags:MessageFlags.Ephemeral};
  if(i.replied||i.deferred)await i.followUp(payload).catch(()=>{});else if(i.isRepliable())await i.reply(payload).catch(()=>{});
 }
});
client.on("error",e=>console.error("[ZYPhor Salas] Erro do Discord:",e));
process.on("unhandledRejection",e=>console.error("[ZYPhor Salas] Promise rejeitada:",e));
client.login(TOKEN).catch(e=>{console.error("[ZYPhor Salas] Falha no login:",e);process.exitCode=1;});
