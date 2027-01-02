import { rollUpCoco } from './coco-report';

describe("Coco's greetings report (D-117)", () => {
  it('groups by stage with click and hush rates, most shown first', () => {
    const r = rollUpCoco([
      { stage: 'buddy', name: 'coco_shown', count: 10 },
      { stage: 'buddy', name: 'coco_hushed', count: 1 },
      { stage: 'onTheWay', name: 'coco_shown', count: 4 },
      { stage: 'onTheWay', name: 'coco_clicked', count: 3 },
    ]);
    expect(r.stages.map((s) => s.stage)).toEqual(['buddy', 'onTheWay']);
    expect(r.stages[0]).toMatchObject({
      shown: 10,
      hushRate: 0.1,
      clickRate: 0,
    });
    expect(r.stages[1]).toMatchObject({ clicked: 3, clickRate: 0.75 });
    expect(r.total).toMatchObject({ shown: 14, clicked: 3, hushed: 1 });
  });

  it('has no rate without anything shown, and files a missing stage as unknown', () => {
    const r = rollUpCoco([{ stage: null, name: 'coco_hushed', count: 2 }]);
    expect(r.stages[0]).toMatchObject({
      stage: 'unknown',
      hushed: 2,
      hushRate: null,
      clickRate: null,
    });
  });

  it('is empty with no rows', () => {
    expect(rollUpCoco([])).toEqual({
      total: {
        stage: 'all',
        shown: 0,
        clicked: 0,
        hushed: 0,
        clickRate: null,
        hushRate: null,
      },
      stages: [],
    });
  });
});
