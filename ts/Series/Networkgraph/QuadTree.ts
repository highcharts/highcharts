/* *
 *
 *  Networkgraph series
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Paweł Fus
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 * */

'use strict';

/* *
 *
 *  Imports
 *
 * */

import type Point from '../../Core/Series/Point';

import QuadTreeNode from './QuadTreeNode.js';

/* *
 *
 *  Class
 *
 * */

/**
 * The QuadTree class. Used in Networkgraph chart as a base for Barnes-Hut
 * approximation.
 *
 * @class
 * @name Highcharts.QuadTree
 *
 * @param {number} x
 *        Left position of the plotting area
 * @param {number} y
 *        Top position of the plotting area
 * @param {number} width
 *        Width of the plotting area
 * @param {number} height
 *        Height of the plotting area
 */
class QuadTree {

    /* *
     *
     *  Constructor
     *
     * */

    /** @internal */
    public constructor(
        x: number,
        y: number,
        width: number,
        height: number
    ) {
        // Boundary rectangle:
        this.box = {
            left: x,
            top: y,
            width: width,
            height: height
        };

        this.maxDepth = 25;

        this.root = new QuadTreeNode(this.box);

        this.root.isInternal = true;
        this.root.isRoot = true;
        this.root.divideBox();
    }

    /* *
     *
     *  Properties
     *
     * */

    /** @internal */
    public box: Record<string, number>;

    /** @internal */
    public maxDepth: number;

    /** @internal */
    public root: QuadTreeNode;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Calculate mass of the each QuadNode in the tree.
     * @internal
     */
    public calculateMassAndCenter(): void {
        this.visitNodeRecursive(
            null,
            function (node: QuadTreeNode): void {
                node.updateMassAndCenter();
            }
        );
    }

    /**
     * Insert nodes into the QuadTree
     *
     * @param {Array<Highcharts.Point>} points
     *        Points as nodes
     * @internal
     */
    public insertNodes(
        points: Array<Point>
    ): void {
        for (const point of points) {
            this.root.insert(point, this.maxDepth);
        }
    }

    /**
     * Depth first traversal (DFS) in postorder: the callback runs for each
     * node after its children, reminder:
     *
     * ```
     *     (a)
     *     / \
     *   (b) (c)
     *   / \
     * (d) (e)
     * ```
     *
     * DFS (postorder): `d -> e -> b -> c -> a`
     *
     * @param {Highcharts.QuadTreeNode|null} node
     *        QuadTree node
     * @param {Function} afterCallback
     *        Function to be called after visiting children nodes.
     * @internal
     */
    public visitNodeRecursive(
        node: (QuadTreeNode|null),
        afterCallback: (node: QuadTreeNode) => void
    ): void {
        if (!node) {
            node = this.root;
        }

        for (const qtNode of node.nodes) {
            if (qtNode.isInternal) {
                this.visitNodeRecursive(qtNode, afterCallback);
            }
            afterCallback(qtNode);
        }

        if (node === this.root) {
            afterCallback(node);
        }
    }

}

/* *
 *
 *  Default Export
 *
 * */

export default QuadTree;
