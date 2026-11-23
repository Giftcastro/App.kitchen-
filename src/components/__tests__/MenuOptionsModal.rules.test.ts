import { groupDraftProblem, parseExtraPrice } from '../admin/MenuOptionsModal';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({}) }));
jest.mock('../../context/MenuOptionsContext', () => ({ useMenuOptions: () => ({}) }));

const existing = [{ id: 'g1', name: 'Bread', minChoices: 1, maxChoices: 1, isActive: true, choices: [] }];

describe('Meal Options editor rules (same limits as the database)', () => {
  it('needs a name that is not already used', () => {
    expect(groupDraftProblem({ name: ' ', required: true, maxChoices: '1' }, existing)).toMatch(/Enter a name/);
    expect(groupDraftProblem({ name: 'bread', required: true, maxChoices: '1' }, existing)).toMatch(/already exists/);
    expect(groupDraftProblem({ name: 'Bread', required: true, maxChoices: '1' }, existing, 'g1')).toBeNull();
  });

  it('allows 1 to 10 choices', () => {
    expect(groupDraftProblem({ name: 'Side', required: false, maxChoices: '0' }, existing)).toMatch(/1 to 10/);
    expect(groupDraftProblem({ name: 'Side', required: false, maxChoices: '11' }, existing)).toMatch(/1 to 10/);
    expect(groupDraftProblem({ name: 'Side', required: false, maxChoices: '2' }, existing)).toBeNull();
  });

  it('reads an extra price from R0 to R500', () => {
    expect(parseExtraPrice('')).toBe(0);
    expect(parseExtraPrice('R 12.50')).toBe(12.5);
    expect(parseExtraPrice('-5')).toBeNull();
    expect(parseExtraPrice('501')).toBeNull();
    expect(parseExtraPrice('12.555')).toBeNull();
  });
});
