// THE HOLIDAY SWITCH
// true  = Christmas theme (colours, snow, Santa hats, holiday text)
// false = original look
export const HOLIDAY_THEME = true;

// Picks the text to show: themed('normal text', 'holiday text')
export const themed = (original, holiday) => (HOLIDAY_THEME ? holiday : original);
