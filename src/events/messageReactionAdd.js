const { Events } = require('discord.js');

module.exports = {
  name: Events.MessageReactionAdd,
  once: false,
  async execute(reaction, user, client) {
    if (user.bot) return;
    if (!reaction.message.guild) return;

    try {
      await client.activityTracker.updateActivity(
        reaction.message.guild.id,
        user.id,
        'reaction_add',
        { 
          channel_id: reaction.message.channel.id,
          emoji: reaction.emoji?.toString() 
        }
      );
    } catch (err) {
      console.error('[ACTIVITY] Tepki aktivitesi guncellenirken hata:', err.message);
    }
  },
};